import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (path) => readFileSync("public/" + path, "utf8");
function load(storage = {}, denyWrite = () => false) {
  const nodes = {},
    ctx = vm.createContext({
      window: { scrollTo() {} },
      document: { getElementById: (id) => (nodes[id] ??= {}) },
      localStorage: {
        setItem: (k, v) => {
          if (denyWrite(k)) throw Error("Storage write failed");
          storage[k] = v;
        },
        getItem: (k) => storage[k] ?? null,
        removeItem: (k) => {
          if (denyWrite(k)) throw Error("Storage write failed");
          delete storage[k];
        },
      },
      location: { protocol: "file:" },
      clearInterval,
      clearTimeout,
      setTimeout,
      setInterval,
      performance,
    });
  const run = (code) => vm.runInContext(code, ctx);
  for (const [, path] of read("index.html").matchAll(/script src="([^"]+)"/g))
    run(read(path));
  return { run, nodes };
}
test("sessions and completion survive reload", () => {
  const store = {},
    { run, nodes } = load(store);
  run("choose(0);openMove(0);adjust(0,-1)");
  assert.equal(run("record().counts[0][0]"), 0);
  run("adjust(0,1);toggle()");
  assert.match(nodes.app.innerHTML, /1 moves? completed/);
  assert.equal(load(store).run("todaySelection().id===0 && complete(0)"), true);
  run("openMove(0);toggle()");
  assert.equal(run("complete(0)"), false);
});
test("all exercises render two distinct illustrated positions", () => {
  const { run, nodes } = load();
  for (let i = 0; i < run("moves.length"); i++) {
    if (run(`moves[${i}].gym`)) continue;
    run("openMove(" + i + ")");
    const setup = run("poseMarkup()");
    assert.equal(nodes.app.innerHTML.match(/<svg/g).length, 1);
    run("setStep(1)");
    assert.notEqual(run("poseMarkup()"), setup);
    run("setStep(2)");
    assert.equal(run("poseMarkup()"), setup);
  }
});
test("journal escapes notes and shows dislocation alert", () => {
  const { run, nodes } = load();
  for (const id of ["pain", "slip", "after", "note"])
    nodes[id] = { value: id === "slip" ? "Dislocated" : "<img>" };
  run("logDay()");
  assert.match(nodes.msg.textContent, /urgent/);
  assert.ok(!nodes.app.innerHTML.includes("<img>"));
});
test("cache includes all scripts and styles", () => {
  const sw = read("sw.js");
  new vm.Script(sw);
  const html = read("index.html");
  const manifest = JSON.parse(read("app.webmanifest"));
  for (const icon of manifest.icons) {
    assert.ok(sw.includes("./" + icon.src));
    assert.ok(read(icon.src).length);
  }
  for (const [, name] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (name.startsWith("#") || name === "./") continue;
    assert.ok(sw.includes("./" + name));
    assert.ok(read(name).length);
  }
});
test("guided steps cycle without changing counts", () => {
  const { run, nodes } = load();
  const parts = run("openMove(3); demoPhases(3).length");
  for (let i = 0; i < parts - 2; i++) run("showStep(1)");
  assert.match(nodes.cue.innerHTML, /STEP 3 OF 3/);
  run("showStep(1); showStep(1)");
  assert.match(nodes.cue.innerHTML, /STEP 1 OF 3/);
  assert.equal(run("record().counts"), undefined);
});
test("left and right totals persist separately, even in unfinished sessions", () => {
  const store = {},
    first = load(store);
  first.run("openMove(3);adjust(0,1);adjust(1,1);adjust(1,1)");
  const { run, nodes } = load(store);
  run("go(2)");
  assert.match(
    nodes.app.innerHTML,
    /In progress · Supported elbow bend · L 1 · R 2/,
  );
  run("openMove(3);toggle();go(2)");
  assert.match(nodes.app.innerHTML, /✓ Supported elbow bend · L 1 · R 2/);
});

test("legacy journal fields load without rewriting the original backup", () => {
  const legacy = '{"2026-12-11":{"done":[0,0,5],"counts":{"5":[2,1]},"pain":0,"slip":"Stable","after":"—","logged":true}}';
  const store = { movewell1: legacy };
  const { run } = load(store);
  assert.equal(store.movewell1, legacy);
  assert.equal(run('dayData["2026-12-11"].done.join(",")'), "0,5");
  assert.equal(run('dayData["2026-12-11"].pain'), "0");
  assert.equal(run('dayData["2026-12-11"].after'), "");
});

test("corrupt journal stays intact when adding new activity", () => {
  const store = { movewell1: '{"2026-12-11":{"done":[99]}}' };
  const { run, nodes } = load(store);
  run("openMove(0);adjust(0,1)");
  assert.equal(store.movewell1, '{"2026-12-11":{"done":[99]}}');
  assert.match(nodes.notice.textContent, /original/i);
});

test("a skipped exercise without counted reps stays incomplete and appears in history", () => {
  const { run, nodes } = load();
  run("choose(1);openMove(3);skipMove();go(2)");
  assert.equal(run("complete(3)"), false);
  assert.match(nodes.app.innerHTML, /Skipped · Supported elbow bend/);
  assert.equal(run("activityTotals(record()).partial"), 1);
});

test("returning to an unfinished exercise restores the saved step and both counts", () => {
  const store = {};
  load(store).run("choose(1);openMove(3);showStep(1);adjust(0,1);adjust(0,1);adjust(1,1)");
  const { run } = load(store);
  run("openMove(3)");
  assert.equal(run("step"), 1);
  assert.equal(run("totals(record(),3)"), "L 2 · R 1");
  assert.equal(run("replay === null && timer === null"), true);
});

test("full backups round-trip weekly plans and paused journal data", async () => {
  const source = load({});
  source.run("saveWeek([[], [3, 0], [], [5], [], [], []]); openMove(3); showStep(1); adjust(1, 1)");
  const file = source.run("JSON.stringify(backupContents())");
  const store = {};
  const target = load(store);
  target.run("go(2)");
  await target.run(`readBackup({ size: 300, text: async () => ${JSON.stringify(file)} })`);
  assert.match(target.nodes["import-preview"].innerHTML, /Monday.*Supported elbow bend · Chair rise/s);
  assert.equal(target.run("customWeek"), null);
  target.nodes["import-plan"] = { checked: true };
  target.nodes["import-mode"] = { value: "keep" };
  target.run("confirmImport()");
  const reloaded = load(store);
  assert.equal(reloaded.run("customWeek[1].join(',')"), "3,0");
  assert.equal(reloaded.run("record().resume.step"), 1);
  assert.equal(reloaded.run("record().counts[3][1]"), 1);
});

test("legacy journal backups preserve the weekly plan on this device", async () => {
  const store = { "movewell-week": "[[],[3],[],[],[],[],[]]" };
  const { run, nodes } = load(store);
  run("go(2)");
  await run(`readBackup({ size: 30, text: async () => '{"2026-12-10":{"done":[2]}}' })`);
  nodes["import-mode"] = { value: "keep" };
  run("confirmImport()");
  assert.equal(store["movewell-week"], "[[],[3],[],[],[],[],[]]");
  assert.equal(run('dayData["2026-12-10"].done[0]'), 2);
});

test("validates the full backup before applying either part", () => {
  const { run } = load();
  assert.throws(() => run(`parseBackup({format:"MoveWell", version:1, journal:{"2026-12-10":{done:[2]}},
    weeklyPlan: [[0],[0],[0],[0],[0],[],[0]]})`), /weekly plan/);
  assert.throws(() => run('parseBackup({format:"MoveWell", version:2, journal:{}})'), /version/);
});

test("a failed plan write leaves the journal restore intact and allows a plan-only retry", async () => {
  const store = {};
  let full = true;
  const { run, nodes } = load(store, (key) => key === "movewell-week" && full);
  run("go(2)");
  await run(`readBackup({size:300, text:async () => JSON.stringify({
    format:"MoveWell", version:1, journal:{"2026-12-10":{done:[2]}}, weeklyPlan:[[],[3],[],[],[],[],[]]
  })})`);
  nodes["import-mode"] = { value: "keep" };
  nodes["import-plan"] = { checked: true };
  run("confirmImport()");
  assert.equal(run('dayData["2026-12-10"].done[0]'), 2);
  assert.equal(run("customWeek"), null);
  assert.match(nodes["backup-message"].textContent, /Journal restored.*couldn’t save the weekly plan/);
  assert.equal(run("Object.keys(pendingImport.journal).length"), 0);
  full = false;
  run("confirmImport()");
  assert.equal(run("customWeek[1][0]"), 3);
});

test("a plan-only backup can restore the starter schedule with explicit selection", async () => {
  const store = { "movewell-week": "[[],[3],[],[],[],[],[]]" };
  const { run, nodes } = load(store);
  run("go(2)");
  await run(`readBackup({size:100, text:async () => '{"format":"MoveWell","version":1,"journal":{},"weeklyPlan":null}'})`);
  nodes["import-plan"] = { checked: false };
  run("confirmImport()");
  assert.match(nodes["backup-message"].textContent, /Select the weekly plan/);
  assert.equal(run("customWeek[1][0]"), 3);
  nodes["import-plan"].checked = true;
  run("confirmImport()");
  assert.equal(store["movewell-week"], undefined);
  assert.equal(run("customWeek"), null);
  assert.equal(store.movewell1, undefined);
});

test("every exercise has complete instructions and a working illustration rig", () => {
  const { run } = load();
  const count = run("moves.length");
  assert.ok(count >= 19);
  for (let id = 0; id < count; id++) {
    const move = run(`moves[${id}]`);
    for (const field of ["name", "focus", "area", "dose", "equipment", "position", "why", "feel", "easier", "stop"]) {
      assert.ok(typeof move[field] === "string" && move[field].length, `${id} ${field}`);
    }
    assert.equal(move.steps.length, 3);
    assert.equal(move.stepNames.length, 3);
    assert.equal(move.poseText.length, 2);
    assert.ok(move.cues.length >= 2 && move.mistakes.length >= 2, `${id} cues`);
    assert.ok(Number.isInteger(move.target) && move.target > 0);
    assert.ok(move.tempo.move >= 2 && move.tempo.back >= 2, `${id} tempo is slow`);
    assert.ok(run(`thumb(${id})`).startsWith("<svg"));
  }
});

test("original exercise IDs, doses and sessions are unchanged", () => {
  const { run } = load();
  assert.deepEqual(JSON.parse(run("JSON.stringify(moves.slice(0, 6).map((m) => [m.name, m.dose]))")), [
    ["Chair rise", "5 reps"], ["Seated heel lift", "6 reps"], ["Standing side lift", "4 each side"],
    ["Supported elbow bend", "5 each side"], ["Forearm turn", "5 each side"], ["Seated knee extension", "5 each side"],
  ]);
  assert.equal(run("JSON.stringify(sessions.slice(0, 3))"), "[[0,1,2],[3,4,5],[1,0,5]]");
});

test("shoulder stability session holds gentle isometrics only", () => {
  const { run } = load();
  const ids = run("JSON.stringify(sessions[4])");
  assert.equal(labelsFor(run, 4), "Shoulder stability");
  for (const id of JSON.parse(ids)) {
    assert.equal(run(`moves[${id}].area`), "Shoulder stability");
    assert.equal(run(`moves[${id}].iso`), true);
    assert.equal(run(`moves[${id}].review`), true);
    assert.match(run(`moves[${id}].stop`), /slipping/);
  }
});
function labelsFor(run, id) { return run(`labels[${id}]`); }

test("every session uses valid exercises and the starter week keeps two recovery days", () => {
  const { run } = load();
  assert.equal(run("sessionIds.every((id) => sessions[id].every(validMove) && sessions[id].length <= maxDayMoves)"), true);
  assert.equal(run("needsRecovery(defaultWeek)"), false);
  assert.equal(run("schedule.filter((id) => id === -1).length"), 2);
  assert.doesNotThrow(() => run("validateWeek(defaultWeek)"));
});

test("journals accept new session IDs and reject unknown ones", () => {
  const { run } = load();
  assert.equal(run(`validateJournal({"2026-12-12":{done:[7],session:4,counts:{"7":[3,2]}}})["2026-12-12"].session`), 4);
  assert.equal(run(`validateJournal({"2026-12-12":{done:[],session:7}})["2026-12-12"].session`), 7);
  assert.throws(() => run(`validateJournal({"2026-12-12":{done:[],session:99}})`), /session/);
  assert.throws(() => run(`validateJournal({"2026-12-12":{done:[${run("moves.length")}]}})`), /exercise/);
});

test("older saved weeks with one exercise day at a time remain valid", () => {
  const store = { "movewell-week": "[[],[0,1,2],[],[3,4,5],[],[1,0,5],[]]" };
  const { run } = load(store);
  assert.equal(run("customWeek[3].join(',')"), "3,4,5");
  assert.equal(run("weekReadError"), false);
});

test("demo timeline loops through set up, move, hold and return without counting reps", () => {
  const { run } = load();
  run("openMove(13)");
  const names = run("JSON.stringify(demoPhases(13).map((p) => p.name))");
  assert.deepEqual(JSON.parse(names), ["Get ready", "Move", "Hold", "Return", "Relax"]);
  const total = run("demoLength(13)");
  assert.equal(total, 1.5 + 3 + 3 + 3 + 1);
  assert.equal(run("demoFrame(13, 0).name"), "Get ready");
  assert.equal(run("demoFrame(13, 3).name"), "Move");
  assert.equal(run("demoFrame(13, 4.6).count"), 3);
  assert.equal(run("demoFrame(13, 4.6).hold"), true);
  assert.equal(run("demoFrame(13, total + 3).name".replace("total", total)), "Move");
  assert.notEqual(run("demoFrame(13, 2.5).svg"), run("demoFrame(13, 0).svg"));
  assert.equal(run("demoFrame(13, 3, true).svg"), run("pose(13, 1)"));
  assert.equal(run("record().counts"), undefined);
});

test("isometric demos press, hold and release with an effort meter", () => {
  const { run } = load();
  const names = JSON.parse(run("JSON.stringify(demoPhases(7).map((p) => p.name))"));
  assert.deepEqual(names, ["Get ready", "Press gently", "Hold", "Release slowly", "Relax"]);
  assert.match(run("pose(7, 1)"), /EFFORT/);
  assert.match(run("pose(7, 1)"), /SEEN FROM ABOVE/);
});

test("the hold timer counts down without logging a hold and stops on exit", () => {
  const { run, nodes } = load();
  run("openMove(7); hold()");
  assert.match(nodes.hold.textContent, /Holding · 5s/);
  assert.equal(run("holdTimer !== null"), true);
  assert.equal(run("record().counts"), undefined);
  run("go(0)");
  assert.equal(run("holdTimer"), null);
});

test("exercise pages show the full guidance for a new movement", () => {
  const { run, nodes } = load();
  run("openMove(8)");
  const html = nodes.app.innerHTML;
  for (const text of ["Why it helps", "How to do it", "Key cues", "Common mistakes", "Where you should feel it", "Make it easier", "When to stop", "Hold tracker"]) {
    assert.ok(html.includes(text), text);
  }
});

test("Exercises tab goes from categories to a category to an exercise with details below the demo", () => {
  const { run, nodes } = load();
  run("navigate(5)");
  assert.match(nodes.app.innerHTML, /Shoulder stability/);
  assert.equal((nodes.app.innerHTML.match(/class="category"/g) || []).length, run("categories.length"));
  assert.equal(run("categories.every(({ area }) => moves.some((m) => m.area === area))"), true);
  assert.equal(run("moves.every((m) => (m.gym ? gymCategories : categories).some(({ area }) => area === m.area))"), true);
  run("openArea('Shoulder stability')");
  const list = nodes.app.innerHTML;
  for (const name of ["Shoulder blade setting", "Outward press at the wall", "Side press at the wall"]) assert.ok(list.includes(name), name);
  assert.ok(!list.includes("Bridge"));
  run("openMove(7, 1)");
  const page = nodes.app.innerHTML;
  assert.match(page, /Back to Shoulder stability/);
  assert.ok(page.indexOf("pose-art") < page.indexOf("Why it helps"));
  assert.ok(page.indexOf("Why it helps") < page.indexOf("Hold tracker"));
  run("returnFromExercise()");
  assert.match(nodes.app.innerHTML, /Outward press at the wall/);
  run("navigate(5)");
  assert.match(nodes.app.innerHTML, /Choose an area/);
});

test("swiping moves through the demo's own steps without changing counts", () => {
  const { run, nodes } = load();
  run("openMove(9, 1)");
  const names = run("demoPhases(9).map((phase) => phase.name)");
  assert.deepEqual(Array.from(names), ["Get ready", "Press gently", "Hold", "Release slowly", "Relax"]);
  const left = "swipeStart({changedTouches:[{clientX:300,clientY:400}]}); swipeEnd({changedTouches:[{clientX:180,clientY:410}]})";
  const right = "swipeStart({changedTouches:[{clientX:100,clientY:400}]}); swipeEnd({changedTouches:[{clientX:240,clientY:400}]})";
  run(left);
  assert.equal(nodes["demo-phase"].textContent, "Press gently");
  assert.equal(run("step"), 1);
  run(left);
  assert.equal(nodes["demo-phase"].textContent, "Hold");
  run(left);
  assert.equal(nodes["demo-phase"].textContent, "Release slowly");
  assert.equal(run("step"), 2);
  run(right);
  assert.equal(nodes["demo-phase"].textContent, "Hold");
  run("swipeStart({changedTouches:[{clientX:100,clientY:300}]}); swipeEnd({changedTouches:[{clientX:130,clientY:520}]})");
  assert.equal(nodes["demo-phase"].textContent, "Hold", "vertical scroll is not a swipe");
  run(right); run(right); run(right);
  assert.equal(nodes["demo-phase"].textContent, "Relax", "swiping back from Get ready goes round to the last part");
  assert.equal(run("record().counts"), undefined);
  assert.ok(!nodes.app.innerHTML.includes("cue-panel"));
  assert.ok(!nodes.app.innerHTML.includes("step-dots"));
  assert.equal(run("replay === null && replayFrame === null"), true, "swiping while paused does not start the demo");
  assert.equal(nodes.playback.textContent, "▶ Play demo");
  run("swipedAt = 0; tapDemo({ target: {} })");
  assert.equal(nodes.playback.textContent, "❚❚ Pause demo", "a tap on the animation plays it");
  run("tapDemo({ target: {} })");
  assert.equal(nodes.playback.textContent, "▶ Play demo", "a second tap pauses it");
  run("tapDemo({ target: { closest: () => ({}) } })");
  assert.equal(nodes.playback.textContent, "▶ Play demo", "the hidden step buttons do not toggle playback");
});

test("every demo says which way the person faces, and hands are drawn with fingers", () => {
  const { run, nodes } = load();
  assert.equal(run("viewOf(6)"), "back");
  assert.equal(run("viewOf(7)"), "front");
  assert.equal(run("viewOf(9)"), "side");
  for (let i = 0; i < run("moves.length"); i++) assert.ok(["front", "back", "side"].includes(run(`viewOf(${i})`)));
  run("openMove(6, 1)");
  assert.match(nodes.app.innerHTML, /Seen from behind/);
  run("openMove(0, 1)");
  assert.match(nodes.app.innerHTML, /Side view/);
  // A hand is a palm, four two-part fingers and a two-part thumb.
  assert.equal(run("(handShape([0, 0], 90, C, false).match(/<path/g) || []).length"), 11);
});

test("the 3D demo is fully offline and falls back to the drawings", () => {
  const sw = read("sw.js");
  const figure = read("src/figure3d.js");
  // Every import is a local file, and every file it needs is cached for offline use.
  for (const [, file] of figure.matchAll(/from "\.\/([^"]+)"/g)) assert.ok(sw.includes("./src/" + file), file);
  assert.ok(!/https?:\/\//.test(figure), "no network addresses");
  assert.match(read("src/three.module.js"), /from '\.\/three\.core\.js'/);
  assert.ok(sw.includes("./src/three.core.js"));
  assert.match(read("index.html"), /<script type="module" src="src\/figure3d\.js">/);
  // Without WebGL or before the module loads, the exercise page shows the drawn figure.
  const { run, nodes } = load();
  run("openMove(7, 1)");
  assert.match(nodes.app.innerHTML, /<div id="pose-art"><svg/);
});

test("the gym library has its own tab, and every gym exercise has a 3D demo", () => {
  const { run, nodes } = load();
  const gymIds = run("moves.map((m, id) => m.gym ? id : -1).filter((id) => id >= 0)");
  assert.ok(gymIds.length >= 30);
  assert.equal(gymIds[0], 19, "gym exercises are appended after the rehab exercises");
  run("navigate(5)");
  assert.match(nodes.app.innerHTML, /Rehab/);
  run("setLibraryMode('gym')");
  const tab = nodes.app.innerHTML;
  assert.match(tab, /Gym exercises/);
  assert.equal((tab.match(/class="category"/g) || []).length, run("gymCategories.length"));
  for (const area of ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs & glutes", "Core"]) assert.ok(tab.includes(area), area);
  run("openArea('Chest')");
  assert.match(nodes.app.innerHTML, /Barbell bench press/);
  assert.ok(!nodes.app.innerHTML.includes("Chair rise"));
  run("openMove(19, 1)");
  const page = nodes.app.innerHTML;
  assert.match(page, /Back to Chest/);
  assert.match(page, /class="gym-demo"/);
  assert.equal(run("demoPhases(19).map((p) => p.name).join(' > ')"), "Get ready > Lower > Hold > Press > Relax");
  // Every gym exercise names its muscles; the rehab search keeps to the rehab exercises.
  for (const id of gymIds) {
    const move = run(`moves[${id}]`);
    assert.ok(readFileSync(`public/src/demo-${id}.webp`).length > 1000);
    assert.notEqual(run(`gymDemo(${id},0)`), run(`gymDemo(${id},1)`));
    assert.ok(move.muscles.primary.length && move.steps.length === 3 && move.stepNames.length === 3, move.name);
    assert.match(run(`thumb(${id})`), /<svg/);
  }
  assert.equal(run("rehabIds().length"), 19);
  run("leavePlan(); editWeek()");
  assert.match(nodes.app.innerHTML, /<optgroup label="Gym"><option value="19">Chest: Barbell bench press/);
  const source = read("src/figure3d.js");
  const ids = [...source.matchAll(/^ {2}(\d+): \{/gm)].map((m) => Number(m[1]));
  for (const id of gymIds) assert.ok(ids.includes(id), `3D demo for ${run(`moves[${id}].name`)}`);
});

test("gym days alternate two muscle groups, and Today lists them in order with ticks", () => {
  const { run, nodes } = load();
  assert.equal(run("labels[schedule[1]]"), "Chest & triceps", "Monday is chest and triceps");
  assert.equal(run("labels[schedule[2]]"), "Back & biceps");
  assert.equal(run("labels[schedule[4]]"), "Legs & core");
  for (const id of [7, 8, 9]) {
    const areas = run(`unique(sessions[${id}].map((m) => moves[m].area))`);
    assert.equal(areas.length, 2, labelsFor(run, id));
    assert.equal(run(`sessions[${id}].every((m) => moves[m].gym)`), true, "gym days hold gym exercises only");
  }
  // Each gym day alternates its groups: A, B, A, B, A, B.
  for (const id of [7, 8, 9]) {
    const areas = run(`sessions[${id}].map((m) => moves[m].area)`);
    for (let i = 2; i < areas.length; i++) assert.equal(areas[i], areas[i - 2], `${labelsFor(run, id)} alternates`);
    assert.notEqual(areas[0], areas[1]);
  }
  run("choose(7)");
  let html = nodes.app.innerHTML;
  const order = [...html.matchAll(/<span class="today-area">([^<]+)<\/span><strong>([^<]+)<\/strong>/g)].map((m) => `${m[1]}: ${m[2]}`);
  assert.deepEqual(order, ["Chest: Barbell bench press", "Triceps: Cable triceps pushdown", "Chest: Incline dumbbell press",
    "Triceps: Lying triceps extension", "Chest: Standing cable fly", "Triceps: Overhead triceps extension"]);
  assert.match(html, /<span class="today-number" aria-hidden="true">1<\/span>/);
  assert.match(html, /Barbell bench press<\/strong>\s*<small>3 sets × 8–12 reps/);
  assert.match(html, /Up next · Barbell bench press/);
  assert.ok(!html.includes("Chair rise"));
  // The tick marks an exercise done without leaving Today; the arrow opens its demo.
  run("tickMove(19)");
  html = nodes.app.innerHTML;
  assert.equal(run("complete(19)"), true);
  assert.equal(run("page"), 0);
  assert.match(html, /aria-pressed="true" aria-label="Undo Barbell bench press"/);
  assert.match(html, /Up next · Cable triceps pushdown/, "the next exercise switches to the other muscle group");
  assert.match(html, /Barbell bench press marked done. 1 \/ 6 complete./);
  run("tickMove(19)");
  assert.equal(run("complete(19)"), false);
  assert.match(nodes.app.innerHTML, /onclick="openMove\(20,0\)"/);
  run("openMove(20,0)");
  assert.equal(run("page"), 4);
  assert.match(nodes.app.innerHTML, /Incline dumbbell press/);
  run("go(1)");
  assert.match(nodes.app.innerHTML, /Gym: Chest \+ Triceps · 6 exercises/);
  assert.match(nodes.app.innerHTML, /Rehab: Shoulder stability · 6 exercises/);
});

test("the Plan page lists only the days; each day opens its own page with ticks for today", () => {
  const { run, nodes } = load();
  run("go(1)");
  let html = nodes.app.innerHTML;
  assert.ok(!html.includes("Plan for today"), "no session picker on the Plan page");
  for (let i = 0; i < 7; i++) assert.match(html, new RegExp(`onclick="openDay\\(${i}\\)"`));
  assert.match(html, /<b>Monday<\/b><span>Gym: Chest \+ Triceps · 6 exercises/);
  const weekday = run("new Date().getDay()");
  // Another day opens its own page grouped by muscle group, without ticks.
  const other = weekday === 1 ? 2 : 1;
  run(`openDay(${other})`);
  html = nodes.app.innerHTML;
  assert.match(html, /<span class="today-area">(Chest|Back)<\/span><strong>(Barbell bench press|Lat pulldown)<\/strong>/);
  assert.ok(!html.includes('class="tick"'), "other days cannot be ticked");
  assert.match(html, /Sets count toward today/);
  assert.equal(html.match(/class="pair-sets"/g).length, 3);
  // Today's page can be ticked, and stays open after ticking.
  run("choose(7); openDay(new Date().getDay())");
  assert.match(nodes.app.innerHTML, /<h1>\w+day · Today<\/h1>/);
  run("tickMove(19)");
  assert.equal(run("page"), 1);
  assert.equal(run("complete(19)"), true);
  assert.match(nodes.app.innerHTML, /Barbell bench press marked done. 1 \/ 6 complete./);
  assert.match(nodes.app.innerHTML, /aria-pressed="true" aria-label="Undo Barbell bench press"/);
  // The arrow opens the demo; its back arrow returns to the day, Back to plan returns to the list.
  run("openMove(20,2)");
  assert.match(nodes.app.innerHTML, /aria-label="Back to Plan"/);
  run("returnFromExercise()");
  assert.match(nodes.app.innerHTML, /· Today<\/h1>/);
  run("leavePlanPage()");
  assert.match(nodes.app.innerHTML, /Weekly schedule/);
  run("openDay(2); navigate(1)");
  assert.match(nodes.app.innerHTML, /Weekly schedule/, "the Plan tab always shows the list");
});

test("no yellow warning or disclaimer boxes anywhere; each exercise keeps its stop signs", () => {
  const { run, nodes } = load();
  const pages = ["go(0)", "go(1)", "go(3)", "navigate(5)", "openArea('Shoulder stability')", "openArea('all')", "openMove(7, 1)",
    "openDay(3)", "setLibraryMode('gym')", "openArea('Chest')", "openMove(19, 1)"];
  for (const page of pages) {
    run(page);
    const html = nodes.app.innerHTML;
    for (const text of ["Protect your shoulder", "Not part of your rehab plan", "Loads the shoulder", "review-badge", 'class="warn"', "check it with your physiotherapist"])
      assert.ok(!html.includes(text), `${page}: ${text}`);
  }
  run("openMove(7, 1)");
  assert.match(nodes.app.innerHTML, /<h3>When to stop<\/h3><p>Stop if/);
  const css = read("src/style.css");
  for (const colour of ["#f4eddd", "#644622", "#7a4a14"]) assert.ok(!css.includes(colour), `warning colour ${colour} is gone`);
});

test("gym pairs complete together and keep counts when reopened", () => {
  const { run, nodes } = load();
  for (const session of [7, 8, 9]) {
    run(`choose(${session})`);
    assert.equal(nodes.app.innerHTML.match(/class="gym-pair"/g).length, 3);
    run("record().counts = { [ids()[0]]: [2,0] }; tickMove(ids()[0]); tickMove(...ids().slice(0,2))");
    assert.equal(run("ids().slice(0,2).every(complete)"), true);
    run("tickMove(...ids().slice(0,2))");
    assert.equal(run("ids().some(complete)"), false);
    assert.equal(run("record().counts[ids()[0]][0]"), 2);
  }
});

test("paired sets persist independently and undo completion at two sets", () => {
  const store = {};
  load(store).run("choose(7); adjustPair(19,37,1)");
  const { run } = load(store);
  assert.equal(run("partialSets(record(),19)"), 1);
  assert.equal(run("partialSets(record(),20)"), 0);
  run("adjustPair(19,37,1); adjustPair(19,37,1)");
  assert.equal(run("complete(19) && complete(37)"), true);
  run("adjustPair(19,37,-1)");
  assert.equal(run("record().done.length"), 0);
  assert.equal(run("partialSets(record(),37)"), 2);
});
test("every exercise offers a personal offline clip and a reference video link", () => {
  const { run, nodes } = load();
  assert.equal(run("videos.length"), run("moves.length"));
  run("openMove(0)");
  assert.ok(!nodes.app.innerHTML.includes("clip-card"), "no clip card without IndexedDB");
  run("globalThis.indexedDB = {}");
  for (let i = 0; i < run("moves.length"); i++) {
    const [id, title, channel] = run(`videos[${i}]`);
    assert.match(id, /^[\w-]{11}$/);
    assert.ok(title && channel);
    run(`openMove(${i})`);
    const html = nodes.app.innerHTML;
    assert.ok(html.includes("Add your clip or photo"));
    assert.ok(html.includes(`youtube.com/watch?v=${id}`));
    assert.ok(!html.includes("<iframe"), "nothing streams from YouTube inside the app");
  }
});
test("every exercise shows three bundled key-position photos that are cached offline", () => {
  const { run, nodes } = load();
  const sw = read("sw.js");
  assert.equal(run("positionAngles.length"), run("moves.length"));
  for (let i = 0; i < run("moves.length"); i++) {
    run(`openMove(${i})`);
    for (const shot of ["start", "finish", "finish-alt"]) {
      const path = `src/positions/${i}-${shot}.webp`;
      assert.ok(nodes.app.innerHTML.includes(path));
      assert.ok(read(path).length > 1000);
    }
  }
  assert.ok(sw.includes("./src/positions/${i}-${shot}.webp"));
});
