const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const names = ["Today", "Plan", "Journal", "Guide", "Exercise", "Library"];
const symbols = ["⌂", "▦", "▤", "◇", "", "⊞"];
const tabs = [0, 1, 5, 2, 3];
const steps = ["Set up", "Move", "Return"];
const safetyText = "Skip anything that causes pain, slipping, tingling or a sense the joint may give way. No left-arm loading, overhead work or forced joint angles. If the shoulder is out now, seek emergency care and do not reset it yourself.";
const safety = `<section class="warn"><b>Protect your shoulder</b><p>${safetyText}</p></section>`;

let currentDate = day();
let page = 0;
let focusId = 0;
let fromLibrary = false;
let step = 0;
let timer = null;
let restDeadline = null;
let seconds = 45;
let replay = null;
let replayFrame = null;
let replayProgress = 0;
let transition = null;
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
const record = () => (dayData[currentDate] ??= { done: [] });

function refreshNotice(message = "") {
  $("notice").textContent = [storageNotice, message].filter(Boolean).join(" ");
}

function save() {
  const saved = saveJournal();
  refreshNotice();
  return saved;
}

function currentDay() {
  const nextDate = day();
  if (nextDate === currentDate) return true;
  currentDate = nextDate;
  leaveExercise();
  pendingImport = null;
  go(0);
  refreshNotice("A new day has started. Previous activity is in your journal.");
  return false;
}

function todaySelection() {
  const todayRecord = record();
  if (todayRecord.session === 3) return { id: 3, label: "Custom session", moves: todayRecord.routine };
  const weekday = new Date().getDay();
  if (todayRecord.session === undefined && customWeek) {
    const items = customWeek[weekday];
    return { id: items.length ? 3 : -1, label: items.length ? "Custom session" : "Recovery day", moves: items };
  }
  const id = todayRecord.session ?? schedule[weekday];
  return { id, label: labels[id] || "Recovery day", moves: sessions[id] || [] };
}
const ids = () => todaySelection().moves;
const complete = (id) => record().done.includes(id);
const skipped = (id) => record().skipped?.includes(id);

function go(p = 0) {
  if (day() !== currentDate) { currentDay(); return; }
  leaveExercise();
  if (p !== 2) { pendingImport = null; importRequest++; }
  page = p;
  try {
    if (p === 4) window.sessionStorage?.setItem("movewell-player", currentDate);
    else window.sessionStorage?.removeItem("movewell-player");
  } catch {
    // The journal still offers manual resume when session storage is unavailable.
  }
  const selected = p === 4 ? (fromLibrary ? 5 : 0) : p;
  $("nav").innerHTML = tabs.map((tab) =>
    `<button ${tab === selected ? 'class="on" aria-current="page"' : ""} onclick="navigate(${tab})">
      <span class="nav-icon" aria-hidden="true">${symbols[tab]}</span>${names[tab]}
    </button>`).join("");
  $("app").innerHTML = [today, plan, journal, guide, exercise, library][p]();
  window.scrollTo(0, 0);
  $("app").focus?.({ preventScroll: true });
}

function navigate(tab) {
  transition = null;
  go(tab);
}

function choose(id) {
  if (!currentDay()) return;
  const r = record();
  if (r.session !== id || id === 3) delete r.resume;
  r.session = id;
  if (id === 3) r.routine = [...customWeek[new Date().getDay()]];
  else delete r.routine;
  transition = null;
  preview = null;
  save();
  go(0);
}

function heading(title, subtitle) {
  return `<div class="page-heading"><h1>${title}</h1><p>${subtitle}</p></div>`;
}

function card(id, source = 0) {
  const move = moves[id];
  const detail = movementDetails[id];
  const status = complete(id) ? "Completed" : skipped(id) ? "Skipped" :
    record().counts?.[id]?.some(Boolean) ? totals(record(), id) : "";
  return `<button class="exercise" data-exercise="${id}" onclick="openMove(${id},${source})">
    <span class="thumbnail">${pose(id, 1)}</span>
    <span class="exercise-description"><strong>${move[0]}</strong>
      <small>${move[1]} · ${move[2]}${source ? " · " + detail.equipment : ""}</small>
      ${status ? `<small class="exercise-status">${status}</small>` : ""}
    </span><span class="chevron" aria-hidden="true">›</span>
  </button>`;
}

function today() {
  const selected = todaySelection();
  const items = selected.moves;
  const count = items.filter(complete).length;
  const resume = record().resume;
  const activeId = resume && !complete(resume.id) && !skipped(resume.id) ? resume.id : undefined;
  const next = activeId ?? items.find((id) => !complete(id) && !skipped(id)) ??
    items.find((id) => !complete(id));
  const continuedFromLibrary = next !== undefined && next === activeId && resume?.fromLibrary;
  const date = new Date().toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long",
  });
  const status = items.length ? `${count} / ${items.length} complete` : "";
  return `
    <div class="page-heading today-heading"><div><p class="eyebrow">${date}</p><h1>Today</h1></div></div>
    <section class="hero">
      <div class="hero-copy">
        ${status ? `<span class="hero-status"><span aria-hidden="true"></span>${status}</span>` : ""}
        <h2>${selected.label}</h2>
        <p>${next !== undefined ? `${next === activeId ? "In progress" : "Up next"} · ${moves[next][0]}`
          : items.length ? "All movements marked done." : "Check how you feel today and make time for recovery."}</p>
        <button class="lime" onclick="${next === undefined ? "go(2)" : `openMove(${next},${continuedFromLibrary ? 1 : 0})`}">
          ${next === activeId && next !== undefined ? "Resume exercise" : next === undefined ? "Open check-in" : "Start exercise"}
          <span aria-hidden="true"> →</span>
        </button>
      </div>
      <div class="hero-picture ${next === undefined && !items.length ? "recovery-art" : ""}" aria-hidden="true">
        ${next === undefined && !items.length ? '<div class="recovery-orbit"><span></span><span></span><span></span></div>' : pose(next ?? items[0], 1)}
      </div>
    </section>
    ${transition ? `<div class="transition" role="status">${transition}</div>` : ""}
    <div class="dashboard-grid">
      <div>
        <div class="section-heading"><h2>${items.length ? "Today's exercises" : "Your plan"} </h2>
          <button class="text-button" onclick="go(1)">View plan <span aria-hidden="true">↗</span></button></div>
        ${items.length ? `<div class="exercise-list">${items.map((id) => card(id)).join("")}</div>`
          : '<div class="empty-card"><p>No exercises scheduled for today.</p><button onclick="go(5)">Browse exercise library <span aria-hidden="true">→</span></button></div>'}
      </div>
      <aside class="dashboard-side" aria-label="Activity and safety">${weekStrip()}${safety}</aside>
    </div>`;
}

function openMove(id, source = 0) {
  if (!currentDay() || !validMove(id)) return;
  const r = record();
  if (!source && r.session === undefined) {
    const selected = todaySelection();
    if (selected.moves.includes(id)) {
      r.session = selected.id;
      if (selected.id === 3) r.routine = [...selected.moves];
    }
  }
  focusId = id;
  fromLibrary = Boolean(source);
  if (r.skipped?.includes(id)) r.skipped = r.skipped.filter((item) => item !== id);
  step = r.resume?.id === id ? r.resume.step : 0;
  seconds = 45;
  replayProgress = 0;
  transition = null;
  saveStep();
  go(4);
}

function leaveExercise() {
  clearInterval(timer);
  timer = null;
  restDeadline = null;
  stopReplay();
}

function saveStep() {
  record().resume = { id: focusId, step, fromLibrary };
  save();
}

function stopReplay() {
  clearTimeout(replay);
  replay = null;
  if (replayFrame !== null) window.cancelAnimationFrame?.(replayFrame);
  replayFrame = null;
}

function renderRest() {
  const clock = $("clock");
  if (clock) clock.textContent = timer !== null ? `Pause rest · ${seconds}s`
    : seconds === 45 ? "Start 45-second rest" : seconds ? `Resume rest · ${seconds}s` : "Rest complete · Start again";
}

function rest() {
  if (!currentDay() || page !== 4) return;
  if (timer !== null) {
    seconds = Math.max(0, Math.ceil((restDeadline - Date.now()) / 1000));
    clearInterval(timer);
    timer = null;
    renderRest();
    return;
  }
  stopReplay();
  updatePlaybackButton();
  if (!seconds) seconds = 45;
  restDeadline = Date.now() + seconds * 1000;
  timer = setInterval(() => {
    if (!currentDay()) return;
    seconds = Math.max(0, Math.ceil((restDeadline - Date.now()) / 1000));
    if (!seconds) { clearInterval(timer); timer = null; }
    renderRest();
  }, 250);
  renderRest();
}

function resetRest() {
  if (!currentDay()) return;
  clearInterval(timer);
  timer = null;
  seconds = 45;
  renderRest();
}

function totals(r, id) {
  const counts = r.counts?.[id] || [0, 0];
  return perSide(id) ? `L ${counts[0]} · R ${counts[1]}` : `${counts[0]} reps`;
}

function repControl(side) {
  const n = record().counts?.[focusId]?.[side] || 0;
  const label = perSide(focusId) ? (side === 1 ? "Right" : "Left") : "Reps";
  const target = parseInt(moves[focusId][2], 10);
  return `<div class="counter">
    <button aria-label="Subtract ${label}" onclick="adjust(${side},-1)">−</button>
    <div><small>${label}</small><strong id="side${side}" aria-live="polite">${n} / ${target}</strong></div>
    <button aria-label="Add ${label}" onclick="adjust(${side},1)">+</button>
  </div>`;
}

function adjust(side, delta) {
  if (!currentDay() || page !== 4) return;
  const r = record();
  r.counts ??= {};
  const counts = (r.counts[focusId] ??= [0, 0]);
  counts[side] = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, counts[side] + delta));
  save();
  $("side" + side).textContent = `${counts[side]} / ${parseInt(moves[focusId][2], 10)}`;
}

function poseMarkup() {
  return pose(focusId, step === 1 ? 1 : 0);
}

function cue() {
  const move = moves[focusId];
  return `<div class="step-label"><span>STEP ${step + 1} OF 3</span><strong>${steps[step]}</strong></div>
    <progress aria-label="Exercise step" max="3" value="${step + 1}"></progress>
    <p>${move[step + 5]}</p>`;
}

function showStep(delta) {
  if (!currentDay() || page !== 4) return;
  stopReplay();
  replayProgress = 0;
  setStep(Math.max(0, (step + delta) % 3));
  updatePlaybackButton();
}

function setStep(nextStep, preserveArt = false) {
  step = nextStep;
  saveStep();
  $("cue").innerHTML = cue();
  if (!preserveArt) $("pose-art").innerHTML = poseMarkup();
  $("pose-description").textContent = poseDescriptions[focusId][step === 1 ? 1 : 0];
  const previous = $("previous-step");
  if (previous.disabled !== (step === 0)) previous.disabled = step === 0;
  $("next-step").textContent = step === 2 ? "Repeat steps" : "Next step →";
}

function updatePlaybackButton() {
  $("playback").textContent = replay !== null || replayFrame !== null ? "❚❚ Pause"
    : replayProgress > 0 ? "▶ Resume demo" : "▶ Slow demo";
}

function playDemo() {
  if (!currentDay() || page !== 4) return;
  if (replay !== null || replayFrame !== null) {
    stopReplay();
    updatePlaybackButton();
    return;
  }
  if (timer !== null) rest();
  const sequence = [0, 1, 2];
  if (replayProgress === 0) setStep(0);
  const startAt = replayProgress;
  const started = performance.now();
  const stills = staticDemonstration(focusId) || reducedMotion?.matches || !window.requestAnimationFrame;
  const duration = 2400;
  const run = (now) => {
    if (!currentDay() || page !== 4) return;
    replayProgress = Math.min(duration * 3, startAt + now - started);
    const index = Math.min(2, Math.floor(replayProgress / duration));
    if (step !== sequence[index]) setStep(sequence[index], !stills);
    if (!stills) {
      const fraction = Math.min(1, (replayProgress % duration) / (duration * 0.78));
      const eased = fraction * fraction * (3 - 2 * fraction);
      $("pose-art").innerHTML = replayProgress === duration * 3
        ? poseMarkup() : pose(focusId, index === 1 ? eased : index === 2 ? 1 - eased : 0);
    }
    if (replayProgress >= duration * 3) {
      stopReplay();
      replayProgress = 0;
      updatePlaybackButton();
    } else if (stills) replay = setTimeout(() => run(performance.now()), Math.min(duration, duration - replayProgress % duration));
    else replayFrame = window.requestAnimationFrame(run);
  };
  replay = setTimeout(() => run(performance.now()), 0);
  updatePlaybackButton();
}

function restartDemo() {
  if (!currentDay() || page !== 4) return;
  stopReplay();
  replayProgress = 0;
  setStep(0);
  updatePlaybackButton();
}

function returnFromExercise() {
  transition = null;
  go(fromLibrary ? 5 : 0);
}

function skipMove() {
  if (!currentDay() || page !== 4) return;
  const r = record();
  if (!complete(focusId)) r.skipped = unique([...(r.skipped || []), focusId]);
  delete r.resume;
  transition = `${moves[focusId][0]} skipped. You can return to it any time today.`;
  save();
  go(fromLibrary ? 5 : 0);
}

function toggle() {
  if (!currentDay() || page !== 4) return;
  const r = record();
  const wasComplete = complete(focusId);
  r.done = wasComplete ? r.done.filter((id) => id !== focusId) : unique([...r.done, focusId]);
  if (r.skipped) r.skipped = r.skipped.filter((id) => id !== focusId);
  if (wasComplete) r.resume = { id: focusId, step, fromLibrary };
  else delete r.resume;
  const count = ids().filter(complete).length;
  transition = `${moves[focusId][0]} ${wasComplete ? "reopened." : "marked done."} ${count} moves completed in today's plan.`;
  save();
  go(fromLibrary ? 5 : 0);
}

function exercise() {
  const id = focusId;
  const move = moves[id];
  const details = movementDetails[id];
  return `<div class="player-header">
    <button class="text-button" onclick="returnFromExercise()">← Back to ${fromLibrary ? "library" : "Today"}</button>
    ${heading(move[0], `${move[1]} · 1 set · ${move[2]}`)}
    <p class="player-stop">Stop if you feel pain, slipping, tingling or giving way.</p>
  </div>
  <div class="player-layout">
    <section class="demo">
      <figure>
        <div class="pose-stage" id="pose-art">${poseMarkup()}</div>
        <figcaption id="pose-description">${poseDescriptions[id][step === 1 ? 1 : 0]}</figcaption>
      </figure>
      <div class="demo-controls">
        <button id="playback" onclick="playDemo()">▶ Slow demo</button>
        <button onclick="restartDemo()">↺ Restart</button>
      </div>
    </section>
    <div class="player-actions">
      <section class="cue-panel">
        <div id="cue" aria-live="polite">${cue()}</div>
        <div class="action-row">
          <button id="previous-step" onclick="manualStep(-1)" ${step === 0 ? "disabled" : ""}>Previous</button>
          <button class="primary" id="next-step" onclick="manualStep(1)">${step === 2 ? "Repeat steps" : "Next step →"}</button>
        </div>
      </section>
      <section class="rep-panel">
        <h2>Rep tracker</h2><p>Tap + after a comfortable repetition.</p>
        <div class="counter-grid">${repControl(0)}${perSide(id) ? repControl(1) : ""}</div>
        <div class="rest-row"><button id="clock" onclick="rest()">Start 45-second rest</button><button onclick="resetRest()">Reset rest</button></div>
      </section>
      <div class="action-row finish-actions"><button onclick="skipMove()">Skip exercise</button>
        <button class="primary" onclick="toggle()">${complete(id) ? "Undo completion" : "Mark done ✓"}</button></div>
    </div>
  </div>
  <section class="exercise-tips"><h2>Setup & support</h2><p>${details.equipment} · ${move[5]}</p>
    <h3>What to avoid</h3><p>${details.mistake}</p></section>${safety}`;
}

function manualStep(delta) {
  showStep(delta);
  if (page === 4 && delta < 0 && step === 0) $("next-step").focus?.();
}
function guide() {
  return (
    "<h1>Train for control</h1><p>These are gentle exercise examples for discussion with your clinician. Success means steadier everyday movements and fewer symptoms. Do not force your elbows, knees or feet into a particular shape.</p>" +
    safety +
    '<h2>Before shoulder exercise</h2><section><ol><li>Arrange a shoulder specialist and physiotherapy review for recurrent dislocations and winging. Bring your existing MRI and describe the movements that cause slipping.</li><li>Ask for assessment of instability direction, shoulder blade movement, serratus and trapezius strength, and whether nerve studies are indicated.</li><li>Ask for a supervised plan for rotator cuff control, shoulder blade coordination and gradual loading. Avoid punching, hanging and heavy pressing until cleared.</li></ol><b>Get prompt care for new weakness or numbness. A cold or pale hand after injury requires emergency care.</b></section><details open><summary>Elbows, knees and ankles</summary><p>Because the angles have changed over several years, have a clinician compare resting posture with movement. Ask about elbow carrying angle versus backward bending, knee tracking and flexible versus fixed foot posture. Avoid forcing your arches high or pushing your knees outward.</p></details><details><summary>Weekly review</summary><p>Compare chair rises, walking comfort and elbow control. Log slips, fatigue and next-day symptoms. Never deliberately reproduce a dislocation to measure progress.</p></details><details><summary>Install on iPhone</summary><p>Open the hosted HTTPS site in Safari. Tap Share, Add to Home Screen, enable Open as Web App and tap Add. Launch once online. A local HTML preview cannot install the offline worker.</p></details><details><summary>Clinical references</summary><p><a href="https://www.nhs.uk/live-well/exercise/strength-exercises/">NHS strength exercises</a><br><a href="https://www.leedsth.nhs.uk/patients/resources/elbow-exercises/">Leeds NHS elbow movements</a><br><a href="https://www.orthoinfo.org/bodypart/shoulder/chronic-shoulder-instability/">AAOS shoulder instability</a></p></details>'
  );
}
const savedPlayer = record().resume;
let reopenPlayer = false;
try {
  reopenPlayer = window.sessionStorage?.getItem("movewell-player") === currentDate;
} catch {
  // Manual resume remains available from Today.
}
if (savedPlayer && reopenPlayer) {
  focusId = savedPlayer.id;
  fromLibrary = Boolean(savedPlayer.fromLibrary);
  step = savedPlayer.step;
  go(4);
} else {
  go(0);
}
refreshNotice();
if (typeof window.addEventListener === "function") {
  window.addEventListener("focus", currentDay);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) currentDay();
    else if (page === 4) {
      stopReplay();
      updatePlaybackButton();
      if (timer !== null) rest();
    }
  });
  reducedMotion?.addEventListener?.("change", () => {
    if (page !== 4) return;
    stopReplay();
    replayProgress = 0;
    $("pose-art").innerHTML = poseMarkup();
    updatePlaybackButton();
  });
  setInterval(currentDay, 15000);
}
if (location.protocol !== "file:" && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => { $("status").textContent = "Offline ready"; })
    .catch(() => { $("status").textContent = "Online only"; });
}
