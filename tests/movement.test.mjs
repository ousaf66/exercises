import test from "node:test";
import assert from "node:assert/strict";
import { EX, buildPerson, applyPose, keyframes, gripOf } from "../public/src/figure3d.js";
import { Vector3 } from "../public/src/three.module.js";

const person = buildPerson();
const point = name => person[name].getWorldPosition(new Vector3());
const pose = (id, t) => {
  const frame = keyframes(EX[id].poses, t);
  applyPose(person, frame);
  return frame;
};

test("all 54 animations have continuous limb paths and reachable foot targets", () => {
  assert.equal(Object.keys(EX).length, 54);
  for (const id of Object.keys(EX)) {
    const previous = {};
    for (let step = 0; step <= 100; step++) {
      const frame = pose(id, step / 100);
      for (const side of ["L", "R"]) {
        for (const joint of ["elbow", "wrist", "knee", "ankle"]) {
          const name = joint + side;
          const position = point(name);
          assert.ok(position.toArray().every(Number.isFinite));
          if (previous[name]) assert.ok(position.distanceTo(previous[name]) < .03, id + " " + name + " " + step);
          previous[name] = position;
        }
        const { foot, heel } = frame[side];
        if (foot && !heel) assert.ok(point("ankle" + side).distanceTo(new Vector3(...foot)) < .001, id + " ankle");
      }
    }
  }
});

test("shoulder isometrics stay still, the knee presses down and the clam opens without sliding", () => {
  for (const id of [7, 8, 9, 10, 11, 12, 14]) {
    pose(id, 0);
    const start = point("kneeL"), ankle = point("ankleL"), wrist = point("wristL");
    pose(id, 1);
    if (id <= 11) assert.ok(wrist.distanceTo(point("wristL")) < .0001);
    if (id === 12) assert.ok(point("kneeL").y < start.y - .02);
    if (id === 14) {
      assert.ok(point("kneeL").y > start.y + .1);
      assert.ok(ankle.distanceTo(point("ankleL")) < .001);
    }
  }
});

test("hanging grips meet the rail and torso-mounted bars stay in both hands", () => {
  for (const id of [25, 52, 41, 49]) for (let i = 0; i <= 35; i++) {
    pose(id, i / 35);
    for (const side of ["L", "R"]) {
      const grip = gripOf(person, side);
      if (id === 41) person.chest.worldToLocal(grip);
      if (id === 49) person.root.worldToLocal(grip);
      const [y, z] = id === 41 ? [.275, -.09] : id === 49 ? [-.07, .14] : [2.2, .06];
      assert.ok(Math.hypot(grip.y - y, grip.z - z) < .002, id + " " + i);
    }
  }
});

test("dumbbell presses keep forearms upright and fly arcs keep a consistent elbow bend", () => {
  for (const id of [20, 29, 22, 23, 31]) for (let step = 0; step <= 35; step++) {
    pose(id, step / 35);
    for (const side of ["L", "R"]) {
      const elbow = point("elbow" + side);
      const fore = point("wrist" + side).sub(elbow);
      if (id === 20 || id === 29) assert.ok(fore.y > .2599);
      else assert.ok(Math.abs(fore.angleTo(point("shoulder" + side).sub(elbow)) * 180 / Math.PI - 160) < .01);
    }
  }
});

test("extensions lower from the top and planks keep the supporting elbow near the mat", () => {
  for (const id of [38, 39]) {
    pose(id, 0);
    const start = gripOf(person, "L");
    pose(id, 1);
    assert.ok(gripOf(person, "L").y < start.y - .3);
  }
  for (const id of [50, 53]) for (let step = 0; step <= 35; step++) {
    pose(id, step / 35);
    assert.ok(Math.abs(point("elbowR").y - .05) < .02);
  }
});
