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
  for (let i = 0; i < 6; i++) {
    run("openMove(" + i + ")");
    const setup = run("poseMarkup()");
    assert.equal(nodes.app.innerHTML.match(/<svg/g).length, 1);
    run("showStep(1)");
    assert.notEqual(run("poseMarkup()"), setup);
    run("showStep(1)");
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
  run("openMove(3);showStep(1);showStep(1)");
  assert.match(nodes.cue.innerHTML, /STEP 3 OF 3/);
  run("showStep(1)");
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

test("previewing a routine leaves today's selection intact", () => {
  const { run, nodes } = load();
  run("choose(0);previewPlan(1)");
  assert.match(nodes.app.innerHTML, /Arms & knees/);
  assert.equal(run("todaySelection().id"), 0);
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
    weeklyPlan: [[0],[],[],[],[],[],[0]]})`), /weekly plan/);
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
