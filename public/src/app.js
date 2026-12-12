const $ = (s) => document.getElementById(s),
  names = ["Today", "Plan", "Journal", "Guide"],
  key = "movewell1",
  day = (d = new Date()) => {
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  };
let data = {},
  page = 0,
  seconds = 45,
  timer,
  focusId = 0;
try {
  data = JSON.parse(localStorage.getItem(key) || "{}");
  localStorage.setItem(key, JSON.stringify(data));
} catch {
  warn();
}
function warn() {
  $("notice").textContent =
    "Storage unavailable. Export before closing this window.";
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    warn();
  }
}
function record() {
  return (data[day()] ??= { done: [] });
}
let session = record().session ?? schedule[new Date().getDay()],
  ids = () => sessions[session] || [],
  complete = (i) => record().done.includes(i);
const safety =
  "<section class=warn><b>Protect your shoulder</b><br>Skip anything that causes pain, slipping, tingling or a sense the joint may give way. No left-arm loading, overhead work or forced joint angles. If the shoulder is out now, seek emergency care and do not reset it yourself.</section>";
function go(p = 0) {
  clearInterval(timer);
  timer = null;
  page = p;
  $("nav").innerHTML = names
    .map(
      (n, i) =>
        '<button class="' +
        (i === page ? "on" : "") +
        '" onclick="go(' +
        i +
        ')">' +
        n +
        "</button>",
    )
    .join("");
  $("app").innerHTML = [today, plan, journal, guide, exercise][p]();
  window.scrollTo(0, 0);
}
function choose(i) {
  session = i;
  record().session = i;
  save();
  go(0);
}
function card(i) {
  let m = moves[i];
  return (
    '<button class=exercise onclick="openMove(' +
    i +
    ')">' +
    pose(i, true) +
    "<span>" +
    m[0] +
    "<br><small>" +
    m[1] +
    " · " +
    m[2] +
    "</small></span><b>" +
    (complete(i) ? "✓" : "›") +
    "</b></button>"
  );
}
function today() {
  let s = ids(),
    n = s.filter(complete).length,
    next = s.find((i) => !complete(i));
  return (
    "<div class=hero><div class=row><div><div class=tag>" +
    new Date()
      .toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
      .toUpperCase() +
    "</div><h1>" +
    (labels[session] || "Recovery day") +
    "</h1></div>" +
    (s.length
      ? '<div class=ring style="background:conic-gradient(#d4f995 ' +
        (n * 100) / s.length +
        '%,#38645c 0)"><b>' +
        n +
        " / " +
        s.length +
        "</b></div>"
      : "") +
    "</div><p>" +
    (s.length
      ? "One easy set per move · Rest as needed."
      : "Rest or take an easy walk if comfortable. Check how your joints feel after your last session.") +
    '</p><button onclick="' +
    (next === undefined ? "go(2)" : "openMove(" + next + ")") +
    '">' +
    (next === undefined ? "Log how you feel" : "Begin next exercise →") +
    "</button></div>" +
    weekStrip() +
    safety +
    '<div class=row><b>Session</b><button onclick="go(1)">Change day →</button></div>' +
    s.map(card).join("") +
    "<p><small>Starter routine · Arrange a shoulder and alignment assessment before progressing. See Guide for next steps.</small></p>"
  );
}
function openMove(i) {
  reps = 0;
  focusId = i;
  seconds = 45;
  go(4);
}
function rest() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    $("clock").textContent = "Resume · " + seconds + "s";
    return;
  }
  if (!seconds) seconds = 45;
  let until = Date.now() + seconds * 1000;
  $("clock").textContent = "Pause · " + seconds + "s";
  timer = setInterval(() => {
    seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    $("clock").textContent = seconds
      ? "Pause · " + seconds + "s"
      : "Rest finished · Repeat";
    if (!seconds) {
      clearInterval(timer);
      timer = null;
    }
  }, 250);
}
function toggle() {
  let r = record();
  r.done = complete(focusId)
    ? r.done.filter((x) => x !== focusId)
    : [...r.done, focusId];
  save();
  go(0);
}
function exercise() {
  let i = focusId,
    m = moves[i];
  return (
    '<button onclick="go(0)">‹ Today</button><h2>' +
    m[1] +
    "</h2><h1>" +
    m[0] +
    "</h1><span class=pill>1 set · " +
    m[2] +
    "</span><section><div class=grid>" +
    [0, 1]
      .map(
        (v) =>
          "<div class=pose>" +
          pose(i, v) +
          (v + 1) +
          " · " +
          m[v + 3] +
          "</div>",
      )
      .join("") +
    "</div><ol>" +
    m
      .slice(5)
      .map((x) => "<li>" + x + "</li>")
      .join("") +
    "</ol>" +
    counter() +
    '<button class=full id=clock onclick="rest()">Rest timer · 45s</button></section><div class=grid><button onclick="go(0)">Back</button><button class=primary onclick="toggle()">' +
    (complete(i) ? "Undo completion" : "Mark done ✓") +
    "</button></div>" +
    safety
  );
}
function plan() {
  return (
    "<h1>Your week</h1><p>Choose any session to preview or do today. Leave at least a rest day between strength sessions. Only do the movements you can control comfortably.</p>" +
    labels
      .map(
        (l, i) =>
          "<section><div class=row><div><small>" +
          ["MONDAY", "WEDNESDAY", "FRIDAY"][i] +
          "</small><h3>" +
          l +
          '</h3></div><button onclick="choose(' +
          i +
          ')">Open →</button></div>' +
          sessions[i].map((x) => moves[x][0]).join(" · ") +
          "</section>",
      )
      .join("") +
    '<button class=full onclick="choose(-1)">Choose a recovery day</button><h2>How to progress</h2><section><b>Weeks 1–2 · Learn the movements</b><p>Start with one easy set. Stop well before fatigue. Check symptoms the next morning.</p><b>Weeks 3–4 · Review control</b><p>If comfortable during and the next day, add one repetition to one exercise at a time, up to eight. Stay at the earlier dose if needed.</p><b>Week 5 onward · Reassess</b><p>Review your journal with a physiotherapist before increasing load. Discuss controlled step-ups, supported standing calf raises and resistance work only if appropriate. The calendar never clears you for sport.</p></section><h2>Movement library</h2>' +
    moves.map((_, i) => card(i)).join("")
  );
}
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function field(id, title, options) {
  return (
    "<label>" +
    title +
    '<select id="' +
    id +
    '">' +
    ["Choose…", ...options]
      .map(
        (x) =>
          "<option " +
          (record()[id] === String(x) ? "selected" : "") +
          ">" +
          x +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function journal() {
  let r = record();
  return (
    "<h1>Daily check-in</h1><small>" +
    day() +
    "</small><section>" +
    field(
      "pain",
      "Pain today · 0 none, 10 worst",
      Array.from({ length: 11 }, (_, i) => i),
    ) +
    field("slip", "Shoulder today", [
      "Stable",
      "Felt unstable",
      "Slipped partly out",
      "Dislocated",
    ]) +
    field("after", "Morning after last session", [
      "Same",
      "Better",
      "Worse",
      "First session",
    ]) +
    '<label>What changed?<textarea id=note rows=3 maxlength=800 placeholder="Which movement, side or symptom?">' +
    esc(r.note) +
    '</textarea></label><button class="full primary" onclick="logDay()">Save today</button><p role=status id=msg></p></section>' +
    weekStrip() +
    "<h2>History</h2>" +
    Object.keys(data)
      .sort()
      .reverse()
      .filter((d) => data[d].logged || data[d].done.length)
      .map((d) => {
        let x = data[d];
        return (
          "<section class=log><b>" +
          d +
          "</b><p>" +
          x.done.map((i) => moves[i][0]).join(" · ") +
          "</p>" +
          (x.logged
            ? "Pain " +
              esc(x.pain) +
              " · " +
              esc(x.slip) +
              " · Next morning " +
              esc(x.after) +
              "<br>" +
              esc(x.note)
            : "") +
          "</section>"
        );
      })
      .join("") +
    '<button onclick="backup()">Export journal (.json)</button><p>Stored only in this browser on this device. Clearing site data or removing the app may erase your history. Store exports privately. No cloud sync.</p>'
  );
}
function logDay() {
  let r = record();
  for (let k of ["pain", "slip", "after", "note"])
    r[k] = $(k).value === "Choose…" ? "—" : $(k).value;
  r.logged = true;
  save();
  go(2);
  $("msg").textContent =
    r.slip === "Dislocated"
      ? "Seek urgent medical care. Do not try to put it back."
      : r.after === "Worse" ||
          ["Felt unstable", "Slipped partly out"].includes(r.slip)
        ? "Pause provoking movements and seek a clinical review."
        : "Check-in recorded.";
}
function backup() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "MoveWell-" + day() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function guide() {
  return (
    "<h1>Train for control</h1><p>These are gentle exercise examples for discussion with your clinician. Success means steadier everyday movements and fewer symptoms. Do not force your elbows, knees or feet into a particular shape.</p>" +
    safety +
    '<h2>Before shoulder exercise</h2><section><ol><li>Arrange a shoulder specialist and physiotherapy review for recurrent dislocations and winging. Bring your existing MRI and describe the movements that cause slipping.</li><li>Ask for assessment of instability direction, shoulder blade movement, serratus and trapezius strength, and whether nerve studies are indicated.</li><li>Ask for a supervised plan for rotator cuff control, shoulder blade coordination and gradual loading. Avoid punching, hanging and heavy pressing until cleared.</li></ol><b>Get prompt care for new weakness or numbness. A cold or pale hand after injury requires emergency care.</b></section><details open><summary>Elbows, knees and ankles</summary><p>Because the angles have changed over several years, have a clinician compare resting posture with movement. Ask about elbow carrying angle versus backward bending, knee tracking and flexible versus fixed foot posture. Avoid forcing your arches high or pushing your knees outward.</p></details><details><summary>Weekly review</summary><p>Compare chair rises, walking comfort and elbow control. Log slips, fatigue and next-day symptoms. Never deliberately reproduce a dislocation to measure progress.</p></details><details><summary>Install on iPhone</summary><p>Open the hosted HTTPS site in Safari. Tap Share, Add to Home Screen, enable Open as Web App and tap Add. Launch once online. A local HTML preview cannot install the offline worker.</p></details><details><summary>Clinical references</summary><p><a href="https://www.nhs.uk/live-well/exercise/strength-exercises/">NHS strength exercises</a><br><a href="https://www.leedsth.nhs.uk/patients/resources/elbow-exercises/">Leeds NHS elbow movements</a><br><a href="https://orthoinfo.aaos.org/en/diseases--conditions/chronic-shoulder-instability/">AAOS shoulder instability</a></p></details>'
  );
}
go();
if (location.protocol !== "file:" && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => ($("status").textContent = "Offline ready"))
    .catch(() => ($("status").textContent = "Online only"));
