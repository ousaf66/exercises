import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (path) => readFileSync("public/" + path, "utf8");
function load(storage = {}) {
  const nodes = {},
    ctx = vm.createContext({
      window: { scrollTo() {} },
      document: { getElementById: (id) => (nodes[id] ??= {}) },
      localStorage: {
        setItem: (k, v) => (storage[k] = v),
        getItem: (k) => storage[k],
      },
      location: { protocol: "file:" },
      clearInterval,
    });
  const run = (code) => vm.runInContext(code, ctx);
  for (const [, path] of read("index.html").matchAll(/script src="([^"]+)"/g))
    run(read(path));
  return { run, nodes };
}
test("sessions and completion survive reload", () => {
  const store = {},
    { run, nodes } = load(store);
  run("choose(0);openMove(0);countRep(-1)");
  assert.equal(nodes.reps.textContent, 0);
  run("countRep(1);toggle()");
  assert.match(nodes.app.innerHTML, /1 moves? completed/);
  assert.equal(load(store).run("session===0 && complete(0)"), true);
  run("openMove(0);toggle()");
  assert.equal(run("complete(0)"), false);
});
test("all exercises render two illustrated positions", () => {
  const { run, nodes } = load();
  for (let i = 0; i < 6; i++) {
    run("openMove(" + i + ")");
    assert.equal(nodes.app.innerHTML.match(/<svg/g).length, 2);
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
  for (const [, name] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(sw.includes("./" + name));
    assert.ok(read(name).length);
  }
});
