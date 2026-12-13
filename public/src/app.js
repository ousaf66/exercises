const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const names = ["Today", "Plan", "Journal", "Guide", "Exercise", "Exercises"];
const symbols = ["⌂", "▦", "▤", "◇", "", "⊞"];
const tabs = [0, 5, 1, 2, 3];

let currentDate = day();
let page = 0;
let focusId = 0;
let fromLibrary = false;
let fromPlan = false;
// Where the exercise page's back arrow goes: the Exercises tab, the Plan page or Today.
const backPage = () => (fromLibrary ? 5 : fromPlan ? 1 : 0);
let step = 0;
let timer = null;
let restDeadline = null;
let seconds = 45;
let replay = null;
let replayFrame = null;
let replayProgress = 0;
let cameraView = "auto";
let playbackRate = 1;
function changeView(view) {
  cameraView = view;
  renderDemo(!motionAllowed());
}
function seekDemo(value) {
  stopReplay();
  replayProgress = Number(value) * (demoLength(focusId) * 1000 - 1) / 1000;
  renderDemo(!motionAllowed());
  updatePlaybackButton();
}
let demoShown = -1;
let holdTimer = null;
let holdDeadline = null;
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
  const selected = p === 4 ? backPage() : p;
  $("nav").innerHTML = tabs.map((tab) =>
    `<button ${tab === selected ? 'class="on" aria-current="page"' : ""} onclick="navigate(${tab})">
      <span class="nav-icon" aria-hidden="true">${symbols[tab]}</span>${names[tab]}
    </button>`).join("");
  document.body?.classList?.toggle("player-mode", p === 4);
  $("app").innerHTML = [today, plan, journal, guide, exercise, library][p]();
  window.scrollTo(0, 0);
  $("app").focus?.({ preventScroll: true });
  if (p === 4 && motionAllowed()) playDemo();
  else if (p === 4 && window.Figure3D?.has(focusId)) drawStill();
}

function navigate(tab) {
  transition = null;
  if (tab === 5) libraryArea = null;
  if (tab === 1) { previewDay = null; draftWeek = null; }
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
  save();
  go(0);
}

function heading(title, subtitle) {
  return `<div class="page-heading"><h1>${title}</h1><p>${subtitle}</p></div>`;
}

function card(id, source = 0) {
  const move = moves[id];
  const status = complete(id) ? "Completed" : skipped(id) ? "Skipped" :
    record().counts?.[id]?.some(Boolean) ? totals(record(), id) : "";
  return `<button class="exercise" data-exercise="${id}" onclick="openMove(${id},${source})">
    <span class="thumbnail">${thumb(id)}</span>
    <span class="exercise-description"><strong>${move.name}</strong>
      <small>${move.focus} · ${move.dose}${source ? " · " + move.equipment : ""}</small>
      ${status ? `<small class="exercise-status">${status}</small>` : ""}
    </span><span class="chevron" aria-hidden="true">›</span>
  </button>`;
}

function shoulderReviewText(items) {
  if (!items.some(id => moves[id].gym || moves[id].area === "Shoulder stability")) return "";
  return '<p class="review-note">For clinician review · Avoid left-arm loading, hanging and overhead work with shoulder instability. Stop for pain, slipping or tingling.</p>';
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
    ${shoulderReviewText(items)}
    <section class="hero">
      <div class="hero-copy">
        ${status ? `<span class="hero-status"><span aria-hidden="true"></span>${status}</span>` : ""}
        <h2>${selected.label}</h2>
        <p>${next !== undefined ? `${next === activeId ? "In progress" : "Up next"} · ${moves[next].name}`
          : items.length ? "All movements marked done." : "Check how you feel today and make time for recovery."}</p>
        <button class="lime" onclick="${next === undefined ? "go(2)" : `openMove(${next},${continuedFromLibrary ? 1 : 0})`}">
          ${next === activeId && next !== undefined ? "Resume exercise" : next === undefined ? "Open check-in" : "Start exercise"}
          <span aria-hidden="true"> →</span>
        </button>
      </div>
      <div class="hero-picture ${next === undefined && !items.length ? "recovery-art" : ""}" aria-hidden="true">
        ${next === undefined && !items.length ? '<div class="recovery-orbit"><span></span><span></span><span></span></div>' : thumb(next ?? items[0])}
      </div>
    </section>
    ${transition ? `<div class="transition" role="status">${transition}</div>` : ""}
    <div class="dashboard-grid">
      <div>
        <div class="section-heading"><h2>${items.length ? "Today's exercises" : "Your plan"} </h2>
          <button class="text-button" onclick="go(1)">View plan <span aria-hidden="true">↗</span></button></div>
        ${items.length ? exerciseList(items)
          : '<div class="empty-card"><p>No exercises scheduled for today.</p><button onclick="navigate(5)">Browse exercises <span aria-hidden="true">→</span></button></div>'}
      </div>
      <aside class="dashboard-side" aria-label="Activity">${weekStrip()}</aside>
    </div>`;
}

function isPairedGym(items) {
  return items.length === 6 && items.every((id, i) =>
    moves[id].gym && moves[id].area === moves[items[i % 2]].area) &&
    moves[items[0]].area !== moves[items[1]].area;
}

function exerciseList(items, options = {}) {
  const rows = (group, offset) => group.map((id, i) =>
    todayRow(id, { ...options, number: offset + i + 1 })).join("");
  const paired = isPairedGym(items);
  if (!paired) return `<ol class="today-list">${rows(items, 0)}</ol>`;

  return [0, 2, 4].map((offset) => {
    const pair = items.slice(offset, offset + 2);
    const sets = pair.every(complete) ? 3 : record().pairSets?.[pair.join("-")] || 0;
    const number = offset / 2 + 1;
    const title = pair.map(id => moves[id].area).join(" + ");
    return `<section class="gym-pair">
      <div class="pair-heading">
        <button class="pair-open" aria-expanded="true" aria-controls="pair-${number}" onclick="togglePair(this)">
          <span>Pair ${number}</span> ${title}
        </button>
        <div class="pair-sets">
          <button aria-label="Remove a set from pair ${number}" onclick="adjustPair(${pair.join(",")},-1)" ${sets ? "" : "disabled"}>−</button>
          <output aria-live="polite">${sets} / 3<br>${sets === 3 ? "✓ Complete" : "Sets"}</output>
          <button aria-label="Add a set to pair ${number}" onclick="adjustPair(${pair.join(",")},1)" ${sets === 3 ? "disabled" : ""}>+</button>
        </div>
      </div>
      <ol id="pair-${number}" class="today-list">${rows(pair, offset)}</ol>
    </section>`;
  }).join("");
}

function togglePair(button) {
  const list = $(button.getAttribute("aria-controls"));
  list.hidden = !list.hidden;
  button.setAttribute("aria-expanded", String(!list.hidden));
}

// tick: the call a tick makes, or null on days other than today (they can be opened but not ticked).
function todayRow(id, { source = 0, tickFor, tick = tickFor ? tickFor(id) : `tickMove(${id})`, number } = {}) {
  const move = moves[id];
  const done = complete(id);
  const counted = record().counts?.[id]?.some(Boolean) ? totals(record(), id) : "";
  return `<li class="today-row${done && tick ? " is-done" : ""}" data-exercise="${id}">
    ${tick ? `<button class="tick" aria-pressed="${done}" aria-label="${done ? "Undo" : "Mark"} ${move.name}${done ? "" : " done"}" onclick="${tick}"><span aria-hidden="true">✓</span></button>` : ""}
    <button class="today-open" onclick="openMove(${id},${source})">${number ? `<span class="today-number" aria-hidden="true">${number}</span>` : ""}
      <span class="today-text"><span class="today-area">${move.area}</span><strong>${move.name}</strong>
      <small>${move.dose}${!tick ? "" : skipped(id) ? " · Skipped" : counted ? ` · ${counted}` : ""}</small></span>
      <span class="chevron" aria-hidden="true">›</span><span class="visually-hidden">Open demo</span></button>
  </li>`;
}
function adjustPair(id, partner, delta) {
  if (!currentDay()) return;
  const r = record();
  const key = [id, partner].join("-");
  const finished = complete(id) && complete(partner);
  const sets = (finished ? 3 : r.pairSets?.[key] || 0) + delta;
  if (sets < 0 || sets > 3) return;
  r.pairSets ??= {};
  if (sets && sets < 3) r.pairSets[key] = sets;
  else delete r.pairSets[key];
  if (sets === 3 || finished) {
    tickMove(id, partner);
    return;
  }
  if (r.skipped && delta > 0) r.skipped = r.skipped.filter(item => item !== id && item !== partner);
  transition = null;
  refreshTicks(id, delta);
}

function tickMove(id, partner) {
  const group = partner === undefined ? [id] : [id, partner];
  if (!currentDay() || !group.every(validMove)) return;
  const r = record();
  if (r.session === undefined) {
    const selected = todaySelection();
    if (selected.moves.includes(id)) {
      r.session = selected.id;
      if (selected.id === 3) r.routine = [...selected.moves];
    }
  }
  const wasComplete = group.every(complete);
  const outsideGroup = (item) => !group.includes(item);
  r.done = wasComplete ? r.done.filter(outsideGroup) : unique([...r.done, ...group]);
  if (r.skipped) r.skipped = r.skipped.filter(outsideGroup);
  if (!wasComplete && group.includes(r.resume?.id)) delete r.resume;
  const count = ids().filter(complete).length;
  const name = group.map(item => moves[item].name).join(" + ");
  transition = `${name} ${wasComplete ? "reopened" : "marked done"}. ${count} / ${ids().length} complete.`;
  refreshTicks(id, partner === undefined ? 0 : wasComplete ? -1 : 1);
}

function refreshTicks(id, direction) {
  const collapsed = document.querySelectorAll?.('.pair-open[aria-expanded="false"]') || [];
  save();
  // Stay where you are: Today or the Plan page redraws in place.
  const position = window.scrollY;
  $("app").innerHTML = page === 1 ? plan() : today();
  window.scrollTo(0, position);
  for (const button of collapsed) {
    togglePair(document.querySelector(`[aria-controls="${button.getAttribute("aria-controls")}"]`));
  }
  const row = document.querySelector?.(`[data-exercise="${id}"]`);
  const controls = row?.closest(".gym-pair")?.querySelector(".pair-sets");
  const preferred = controls?.querySelector(direction > 0 ? "button:last-child" : "button:first-child");
  const target = direction ? (preferred?.disabled ? controls.querySelector("button:enabled") : preferred) : row?.querySelector(".tick");
  target?.focus({ preventScroll: true });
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
  cameraView = "auto";
  playbackRate = 1;
  fromLibrary = source === 1;
  fromPlan = source === 2;
  if (r.skipped?.includes(id)) r.skipped = r.skipped.filter((item) => item !== id);
  step = r.resume?.id === id ? r.resume.step : 0;
  seconds = 45;
  replayProgress = phaseStart(id, step) * 1000;
  transition = null;
  saveStep();
  go(4);
}

function leaveExercise() {
  clearInterval(timer);
  timer = null;
  restDeadline = null;
  stopHold();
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

function holdLength() {
  return moves[focusId].tempo.hold;
}

function stopHold() {
  clearInterval(holdTimer);
  holdTimer = null;
  holdDeadline = null;
}

function renderHold(message) {
  const button = $("hold");
  if (!button) return;
  const left = holdDeadline ? Math.max(0, Math.ceil((holdDeadline - Date.now()) / 1000)) : 0;
  button.textContent = holdTimer !== null ? `Holding · ${left}s · Stop` : `Start ${holdLength()}-second hold`;
  if (message !== undefined) $("hold-status").textContent = message;
}

function hold() {
  if (!currentDay() || page !== 4) return;
  if (holdTimer !== null) {
    stopHold();
    renderHold("Hold stopped.");
    return;
  }
  holdDeadline = Date.now() + holdLength() * 1000;
  holdTimer = setInterval(() => {
    if (!currentDay()) return;
    if (Date.now() >= holdDeadline) {
      stopHold();
      renderHold("Hold complete. Relax slowly, then tap + if it felt steady.");
    } else renderHold();
  }, 200);
  renderHold("Build up gently, then keep breathing.");
}

function totals(r, id) {
  const counts = r.counts?.[id] || [0, 0];
  return perSide(id) ? `L ${counts[0]} · R ${counts[1]}` : `${counts[0]} reps`;
}

function repControl(side) {
  const n = record().counts?.[focusId]?.[side] || 0;
  const label = perSide(focusId) ? (side === 1 ? "Right" : "Left") : "Reps";
  const target = moves[focusId].target;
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
  $("side" + side).textContent = `${counts[side]} / ${moves[focusId].target}`;
}

const VIEWS = { front: "Facing you", back: "Seen from behind", side: "Side view" };
// Draw the figure: in 3D when this phone can, otherwise the illustration.
// Each sheet samples the same joint and equipment transforms as the live renderer.
function gymCrop(t) {
  const frame = Math.round(t * 35);
  return `${frame % 6 * 360} ${Math.floor(frame / 6) * 360} 360 360`;
}

function gymDemo(id, t) {
  return `<svg aria-hidden="true" viewBox="0 0 360 360"><svg class="gym-demo" width="360" height="360" overflow="hidden" viewBox="${gymCrop(t)}">
    <image href="src/demo-${id}.webp" width="2160" height="2160"/>
  </svg></svg>`;
}

function drawFigure(t, effort, svg) {
  const art = $("pose-art");
  let in3d = false;
  if (window.Figure3D?.has(focusId)) {
    try {
      in3d = window.Figure3D.draw(art, focusId, t, effort, cameraView);
    } catch (error) {
      console.warn("Switching to offline exercise frames", error);
      window.Figure3D = null;
    }
  }
  if (!in3d) {
    if (moves[focusId].gym) {
      const sheet = art.querySelector?.(".gym-demo");
      if (sheet) sheet.setAttribute("viewBox", gymCrop(t));
      else art.innerHTML = gymDemo(focusId, t);
    } else art.innerHTML = svg();
    art.classList?.remove("is-3d");
  }
  // The 3D camera can look from a different side than the drawing.
  const view = in3d ? window.Figure3D.view(focusId) : viewOf(focusId);
  const selector = $("camera-view");
  if (selector) selector.hidden = !in3d;
  const reading = $("model-angle");
  if (reading) {
    const angle = in3d && window.Figure3D.angle;
    reading.textContent = angle ? "Model · " + angle : "";
    reading.hidden = !angle;
  }
  const chip = $("view-chip");
  chip.hidden = in3d || Boolean(moves[focusId].gym);
  if (chip.textContent !== VIEWS[view]) {
    chip.textContent = VIEWS[view];
    chip.className = `view-chip view-${view}`;
  }
  const meter = $("effort-meter");
  const showMeter = in3d && Boolean(moves[focusId].iso);
  if (meter.hidden !== !showMeter) meter.hidden = !showMeter;
  meter.style?.setProperty?.("--level", effort.toFixed(3));
}

function drawStill() {
  const t = step === 1 ? 1 : 0;
  drawFigure(t, moves[focusId].iso ? t : 0, poseMarkup);
}

function poseMarkup() {
  const t = step === 1 ? 1 : 0;
  return moves[focusId].gym ? gymDemo(focusId, t) : pose(focusId, t);
}

function motionAllowed() {
  return !reducedMotion?.matches && typeof window.requestAnimationFrame === "function";
}

function cue() {
  const move = moves[focusId];
  return `<div class="step-label"><span>STEP ${step + 1} OF 3</span><strong>${move.stepNames[step]}</strong></div>
    <progress aria-label="Exercise step" max="3" value="${step + 1}"></progress>
    <p>${move.steps[step]}</p>`;
}

// Swiping moves through the demo's own steps (Get ready, Move, Hold, Return, Relax).
function showStep(delta) {
  if (!currentDay() || page !== 4) return;
  const phases = demoPhases(focusId);
  const current = demoFrame(focusId, replayProgress / 1000, true).index;
  const next = (current + delta + phases.length) % phases.length;
  replayProgress = phases.slice(0, next).reduce((sum, phase) => sum + phase.dur, 0) * 1000;
  demoShown = -1;
  setStep(phases[next].step, false);
  // Playing: keep playing from the new part. Paused: just show that part, without starting the demo.
  if (replay !== null || replayFrame !== null) renderDemo(false);
  else {
    renderDemo(true);
    $("demo-count").textContent = "";
  }
  updatePlaybackButton();
}

function setStep(nextStep, drawPose = true) {
  step = nextStep;
  saveStep();
  $("cue").innerHTML = cue();
  if (drawPose) drawStill();
  $("pose-description").textContent = moves[focusId].poseText[step === 1 ? 1 : 0];
}

function showDemoStep() {
  $("demo-phase").textContent = moves[focusId].stepNames[step];
  $("demo-count").textContent = "";
  markTimeline(-1, 0);
}

function markTimeline(index, fraction) {
  const segments = $("demo-timeline").children;
  if (!segments) return;
  Array.from(segments).forEach((segment, i) => {
    segment.className = i < index ? "done" : i === index ? "on" : "";
    segment.style.setProperty("--fill", i === index ? fraction.toFixed(3) : i < index ? 1 : 0);
  });
}

function renderDemo(still) {
  const slider = $("demo-seek");
  if (slider) slider.value = replayProgress / demoLength(focusId);
  const frame = demoFrame(focusId, replayProgress / 1000, still);
  drawFigure(frame.t, frame.effort, () => frame.svg);
  if (demoShown !== frame.index) {
    demoShown = frame.index;
    $("demo-phase").textContent = frame.name;
    $("pose-description").textContent = moves[focusId].poseText[frame.step === 1 ? 1 : 0];
  }
  $("demo-count").textContent = frame.count ? (frame.hold ? `${frame.count}s` : String(frame.count)) : "";
  markTimeline(frame.index, still ? 1 : frame.fraction);
  return frame;
}

function updatePlaybackButton() {
  $("playback").textContent = replay !== null || replayFrame !== null ? "❚❚ Pause demo" : "▶ Play demo";
}

function playDemo() {
  if (!currentDay() || page !== 4) return;
  if (replay !== null || replayFrame !== null) {
    stopReplay();
    updatePlaybackButton();
    return;
  }
  const still = !motionAllowed();
  const loop = demoLength(focusId) * 1000;
  if (!still && moves[focusId].gym && replayProgress === 0) {
    replayProgress = phaseStart(focusId, 1) * 1000;
  }
  let last = performance.now();
  demoShown = -1;
  const run = (now) => {
    replay = null;
    replayFrame = null;
    if (!currentDay() || page !== 4) return;
    replayProgress = (replayProgress + Math.max(0, now - last) * playbackRate) % loop;
    last = now;
    const frame = renderDemo(still);
    if (still) replay = setTimeout(() => run(performance.now()), Math.max(50, frame.remaining / playbackRate + 5));
    else replayFrame = window.requestAnimationFrame(run);
  };
  replay = setTimeout(() => run(performance.now()), 0);
  updatePlaybackButton();
}

function restartDemo() {
  if (!currentDay() || page !== 4) return;
  const playing = replay !== null || replayFrame !== null;
  stopReplay();
  replayProgress = 0;
  setStep(0);
  showDemoStep();
  updatePlaybackButton();
  if (playing || motionAllowed()) playDemo();
}

function returnFromExercise() {
  transition = null;
  go(backPage());
}

function skipMove() {
  if (!currentDay() || page !== 4) return;
  const r = record();
  if (!complete(focusId)) r.skipped = unique([...(r.skipped || []), focusId]);
  delete r.resume;
  transition = `${moves[focusId].name} skipped. You can return to it any time today.`;
  save();
  go(backPage());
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
  transition = `${moves[focusId].name} ${wasComplete ? "reopened." : "marked done."} ${count} moves completed in today's plan.`;
  save();
  go(backPage());
}

function timeline(id) {
  return demoPhases(id).map((phase) => `<span style="flex-grow:${phase.dur}"><i></i>
    <small>${phase.name}${phase.dur >= 2 ? ` ${phase.dur}s` : ""}</small></span>`).join("");
}

function exerciseDetails(move) {
  const { move: up, hold: still, back } = move.tempo;
  const list = (items) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
  return `<section class="exercise-tips">
    <p><b>Angle guide</b> · The model shows the inside angle between body segments. A straight elbow or knee reads 180°. Use your clinician’s range and stop for pain or slipping.</p>
    <h2 class="tips-title">${move.name}</h2><p class="quiet">${move.focus} · ${move.dose}</p>
    <div class="tip-grid">
      <div><h2>Why it helps</h2><p>${move.why}</p></div>
      <div><h2>Dose</h2>${list([
        `<b>${move.dose}</b>`,
        `Tempo: ${up}s ${move.iso ? "build up" : "move"}${still ? ` · ${still}s hold` : ""} · ${back}s ${move.iso ? "release" : "return"}`,
        move.gym ? "Rest 1–2 minutes between sets" : "Rest about 45 seconds between sets or sides",
        ...(move.iso ? ["Effort: gentle, about 2–3 out of 10. Nothing should move."] : []),

      ])}</div>
    </div>
    <h3>How to do it</h3><ol>${move.steps.map((text, i) => `<li><b>${move.stepNames[i]}.</b> ${text}</li>`).join("")}</ol>
    <div class="tip-grid">
      <div><h3>Key cues</h3>${list(move.cues)}</div>
      <div><h3>Common mistakes</h3>${list(move.mistakes)}</div>
    </div>
    <h3>Where you should feel it</h3><p>${move.feel}</p>
    ${move.muscles ? `<div class="muscle-map" aria-hidden="true">${muscleMap(focusId)}</div>` : ""}
    <h3>Make it easier</h3><p>${move.easier}</p>
    <h3>Setup &amp; support</h3><p>${move.equipment} · ${move.position}</p>
    <h3>When to stop</h3><p>Stop if ${move.stop}</p>
    ${move.note ? `<p class="quiet">${move.note}</p>` : ""}
  </section>`;
}

function exercise() {
  const id = focusId;
  const move = moves[id];
  const holdTimerButton = move.tempo.hold >= 5
    ? `<div class="hold-row"><button id="hold" onclick="hold()">Start ${move.tempo.hold}-second hold</button>
        <p id="hold-status" role="status"></p></div>` : "";
  const tracker = `      <section class="rep-panel">
        <h2>${move.tempo.hold >= 5 ? "Hold tracker" : "Rep tracker"}</h2>
        <p>Tap + after each comfortable ${move.tempo.hold >= 5 ? "hold" : "repetition"}.</p>
        <div class="counter-grid">${repControl(0)}${perSide(id) ? repControl(1) : ""}</div>
        ${holdTimerButton}
        <div class="rest-row"><button id="clock" onclick="rest()">Start 45-second rest</button><button onclick="resetRest()">Reset rest</button></div>
      </section>
      <div class="action-row finish-actions"><button onclick="skipMove()">Skip exercise</button>
        <button class="primary" onclick="toggle()">${complete(id) ? "Undo completion" : "Mark done ✓"}</button></div>`;
  return `<div class="player-header">
    <button class="text-button back-pill" aria-label="Back to ${fromLibrary ? (libraryArea && libraryArea !== "all" ? libraryArea : "exercises") : fromPlan ? "Plan" : "Today"}" onclick="returnFromExercise()"><span aria-hidden="true">←</span></button>
    ${heading(move.name, `${move.focus} · ${move.dose}`)}
  </div>
  <div class="player-layout">
    <section class="demo" aria-label="Demonstration">
      <figure>
        <div class="pose-stage" ontouchstart="swipeStart(event)" ontouchmove="swipeMove(event)" ontouchend="swipeEnd(event)" ontouchcancel="swipeEnd(event)" onclick="tapDemo(event)">
          <select id="camera-view" aria-label="Camera angle" hidden onclick="event.stopPropagation()" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" onchange="changeView(this.value)">
          <option value="auto">Demo view</option><option value="side">Side</option>
          <option value="front">Front</option><option value="overhead">Overhead</option>
        </select>
          <span id="model-angle" hidden></span>
          <div id="pose-art">${poseMarkup()}</div>
          <div class="tap-flash" id="tap-flash" aria-hidden="true"></div>
          <div class="effort-meter" id="effort-meter" aria-hidden="true" hidden><span>EFFORT</span><b><i></i><em>2–3</em></b><span>gentle</span></div>
          <span class="view-chip view-${viewOf(id)}" id="view-chip" aria-hidden="true">${VIEWS[viewOf(id)]}</span>
          <div class="demo-hud" aria-hidden="true"><span id="demo-phase">${move.stepNames[step]}</span><b id="demo-count"></b></div>
          <button class="visually-hidden" id="previous-step" onclick="manualStep(-1)">Previous part of the demo</button>
          <button class="visually-hidden" id="next-step" onclick="manualStep(1)">Next part of the demo</button>
          <div id="cue" class="visually-hidden" aria-live="polite">${cue()}</div>
        </div>
        <div class="seek-track">
          <input id="demo-seek" aria-label="Inspect movement" type="range" min="0" max="1000" value="0" oninput="seekDemo(this.value)">
          <div class="demo-timeline" id="demo-timeline" aria-hidden="true">${timeline(id)}</div>
        </div>
        <figcaption id="pose-description" class="visually-hidden">${move.poseText[step === 1 ? 1 : 0]}</figcaption>
      </figure>
      <div class="demo-controls">
        <select aria-label="Playback speed" onchange="playbackRate=Number(this.value)">
          <option value="2">2×</option><option selected value="1">1×</option><option value=".5">½×</option><option value=".25">¼×</option>
        </select>
        <button id="playback" onclick="playDemo()">▶ Play demo</button>
        <button onclick="restartDemo()">↺ Restart</button>
      </div>
      ${videoCard(id)}
    </section>
    <div class="player-actions">
      ${shoulderReviewText([id])}
      ${fromLibrary ? "" : tracker}
    </div>
  </div>
  ${fromLibrary ? `${exerciseDetails(move)}<section class="browse-tracker"><h2>Doing it now?</h2>${tracker}</section>` : exerciseDetails(move)}`;
}

// A real-person reference video from YouTube. Only the thumbnail loads up front; the player
// loads when tapped, from YouTube's privacy-enhanced (no-cookie) domain.
function videoCard(id) {
  const video = typeof videos !== "undefined" && videos[id];
  if (!video) return "";
  const [key, title, channel] = video.map(esc);
  const search = encodeURIComponent(`${moves[id].name} proper form`);
  return `<section class="video-card" aria-label="Real-person video">
    <div class="video-frame" id="video-frame">
      <button class="video-poster" onclick="playVideo()" aria-label="Play video: ${title}">
        <img src="https://i.ytimg.com/vi/${key}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">
        <span class="video-play" aria-hidden="true">▶</span>
        <span class="video-label"><b>Watch a real person</b><small>${title}</small></span>
      </button>
    </div>
    <p class="video-meta">${channel} · YouTube · needs internet ·
      <a href="https://www.youtube.com/watch?v=${key}" target="_blank" rel="noopener">Open in YouTube</a> ·
      <a href="https://www.youtube.com/results?search_query=${search}" target="_blank" rel="noopener">More videos</a></p>
  </section>`;
}

function playVideo() {
  const frame = $("video-frame");
  const video = videos[focusId];
  if (!frame || !video) return;
  stopReplay();
  updatePlaybackButton();
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    frame.innerHTML = '<p class="video-offline">You are offline. The 3D demo above still works; the video needs internet.</p>';
    return;
  }
  frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(video[0])}?autoplay=1&rel=0&playsinline=1&modestbranding=1"
    title="${esc(video[1])}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
    referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
}

function manualStep(delta) {
  showStep(delta);
}

// The demo is a slider: the figure follows the finger, then slides to the next part of the same demo.
let swipe = null;
let swipedAt = 0;

// A tap anywhere on the animation plays or pauses it, like the button below.
function tapDemo(event) {
  if (event?.target?.closest?.("button") || Date.now() - swipedAt < 400) return;
  playDemo();
  const flash = $("tap-flash");
  const playing = replay !== null || replayFrame !== null;
  flash.textContent = playing ? "▶" : "❚❚";
  flash.classList?.remove("show");
  void flash.offsetWidth;
  flash.classList?.add("show");
}
function slideArt(transform, opacity, speed) {
  const art = $("pose-art");
  if (!art?.style) return null;
  art.style.transition = speed ? `transform ${speed}ms cubic-bezier(.2,.8,.2,1), opacity ${speed}ms` : "none";
  art.style.transform = transform;
  art.style.opacity = opacity;
  return art;
}

function swipeStart(event) {
  const touch = event.changedTouches?.[0];
  swipe = touch ? { x: touch.clientX, y: touch.clientY, axis: null } : null;
}

function swipeMove(event) {
  const touch = event.changedTouches?.[0];
  if (!swipe || !touch) return;
  const dx = touch.clientX - swipe.x, dy = touch.clientY - swipe.y;
  if (!swipe.axis && Math.hypot(dx, dy) > 8) swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.3 ? "x" : "y";
  if (swipe.axis === "x" && motionAllowed()) slideArt(`translateX(${dx}px)`, String(1 - Math.min(0.5, Math.abs(dx) / 500)), 0);
}

function swipeEnd(event) {
  const touch = event.changedTouches?.[0];
  if (!swipe || !touch) return;
  const dx = touch.clientX - swipe.x, dy = touch.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.3) {
    if (motionAllowed()) slideArt("", "", 220);
    return;
  }
  const delta = dx < 0 ? 1 : -1;
  swipedAt = Date.now();
  if (!motionAllowed()) return manualStep(delta);
  slideArt(`translateX(${-delta * 100}%)`, "0", 160);
  setTimeout(() => {
    manualStep(delta);
    const art = slideArt(`translateX(${delta * 45}%)`, "0", 0);
    void art?.offsetWidth;
    slideArt("", "", 260);
  }, 160);
}
function guide() {
  return (
    "<h1>Train for control</h1><p>These are gentle exercise examples for discussion with your clinician. Success means steadier everyday movements and fewer symptoms. Do not force your elbows, knees or feet into a particular shape.</p>" +
    '<h2>Hypermobility: how to move</h2><section><ul class="guide-list">' +
    "<li><b>Control before range.</b> Work in the middle of each joint’s range. Stop short of the end, even if you can go further.</li>" +
    "<li><b>Soft joints.</b> Keep knees and elbows slightly bent. Do not lock or snap them straight.</li>" +
    "<li><b>Slow tempo.</b> Count 2–3 seconds each way. Slow movement trains the muscles that protect the joint.</li>" +
    "<li><b>Little and often.</b> Short, regular sessions build more control than long, occasional ones.</li>" +
    "<li><b>Flare days.</b> Do fewer reps, choose the gentle holds or rest. Never train through pain, slipping or giving way.</li>" +
    "<li><b>Muscle tiredness is normal.</b> Joint pain, clicking with slipping, tingling or next-day flare-ups are reasons to stop and review.</li>" +
    "</ul></section>" +
    '<h2>Gym pairs and recovery</h2><section>Pairs group exercises for logging. Rest between exercises as needed. Presses also use triceps and rows also use biceps. Take a break if fatigue changes your control. With shoulder instability, avoid left-arm loading, hanging and overhead work pending specialist review.</section>' +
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
  fromPlan = false;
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
    replayProgress = phaseStart(focusId, step) * 1000;
    drawStill();
    showDemoStep();
    updatePlaybackButton();
  });
  setInterval(currentDay, 15000);
  // The 3D figure loads separately; once it is ready, swap it in for the illustration.
  window.addEventListener("figure3d-ready", () => {
    if (page !== 4 || !window.Figure3D.has(focusId)) return;
    if (replay !== null || replayFrame !== null) return;
    const frame = demoFrame(focusId, replayProgress / 1000, true);
    drawFigure(frame.t, frame.effort, () => frame.svg);
  });
  document.addEventListener("keydown", (event) => {
    if (page !== 4 || event.target?.closest?.("input, textarea, select")) return;
    if (event.key === "ArrowRight") manualStep(1);
    else if (event.key === "ArrowLeft") manualStep(-1);
  });
}
if (location.protocol !== "file:" && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => { $("status").textContent = "Offline ready"; })
    .catch(() => { $("status").textContent = "Online only"; });
}
