// 3D exercise demos: a lit, shaded human with a jointed skeleton, built from code (no model files).
// Loaded as a module; it publishes window.Figure3D. The drawn (SVG) figures stay as the fallback.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, Float32BufferAttribute,
  SphereGeometry, CylinderGeometry, ConeGeometry, BoxGeometry, CapsuleGeometry, CircleGeometry,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShadowMaterial, HemisphereLight, DirectionalLight,
  Vector3, Matrix4, Quaternion, Sprite, SpriteMaterial, CanvasTexture, PCFSoftShadowMap, ACESFilmicToneMapping, SRGBColorSpace,
} from "./three.module.js";

const rad = (d) => (d * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Geometry ----------
// A smooth closed tube through elliptical rings [y, rx, rz, x0, z0], capped at both ends.
function loft(rings, seg = 22) {
  // Build top to bottom so every face points outward.
  if (rings[0][0] < rings[rings.length - 1][0]) rings = [...rings].reverse();
  const smooth = [];
  for (let r = 0; r < rings.length - 1; r++) {
    const p0 = rings[Math.max(0, r - 1)], p1 = rings[r], p2 = rings[r + 1], p3 = rings[Math.min(rings.length - 1, r + 2)];
    for (let s = 0; s < 4; s++) {
      const t = s / 4;
      smooth.push(p1.map((_, k) => {
        const a = p0[k] ?? 0, b = p1[k] ?? 0, c = p2[k] ?? 0, d = p3[k] ?? 0;
        return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      }));
    }
  }
  smooth.push(rings[rings.length - 1]);
  const pos = [], idx = [];
  for (const [y, rx, rz, x0 = 0, z0 = 0] of smooth)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(x0 + Math.sin(a) * rx, y, z0 + Math.cos(a) * rz);
    }
  for (let r = 0; r < smooth.length - 1; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i, b = a + seg, a1 = r * seg + ((i + 1) % seg), b1 = a1 + seg;
      idx.push(a, b, a1, b, b1, a1);
    }
  const cap = (ring, up) => {
    const [y, , , x0 = 0, z0 = 0] = smooth[ring];
    const c = pos.length / 3;
    pos.push(x0, y + (up ? 0.002 : -0.002), z0);
    for (let i = 0; i < seg; i++) {
      const a = ring * seg + i, a1 = ring * seg + ((i + 1) % seg);
      if (up) idx.push(c, a, a1); else idx.push(c, a1, a);
    }
  };
  cap(0, true);
  cap(smooth.length - 1, false);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// Surface detail (muscles, bones under the skin) should not throw shadows onto the body.
const detail = (m) => ((m.userData.detail = true), m);
// A rounded rod between two points (collarbones, neck muscles).
function rod(a, b, r, material) {
  const from = new Vector3(...a), to = new Vector3(...b);
  const length = from.distanceTo(to);
  const m = mesh(new CapsuleGeometry(r, length, 4, 10), material);
  m.position.copy(from.clone().add(to).multiplyScalar(0.5));
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
  return m;
}
const capsule = (r, length) => new CapsuleGeometry(r, length, 4, 10).translate(0, -length / 2, 0);
const ball = (r) => new SphereGeometry(r, 24, 16);

// ---------- Materials ----------
const mat = (color, roughness = 0.75, extra = {}) => new MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
// Skin has a soft sheen so it reads as skin rather than plastic.
const skin = (color) => new MeshPhysicalMaterial({ color, roughness: 0.52, metalness: 0, sheen: 0.35, sheenRoughness: 0.55, sheenColor: "#ffb08a" });
const M = {
  skin: skin("#c98d6a"), skinDark: mat("#a86c4d", 0.7), lips: mat("#a2604b", 0.5), iris: mat("#3b2a20", 0.25),
  shorts: mat("#23584a", 0.9), band: mat("#173f35", 0.8), hair: mat("#2a211c", 0.6),
  eye: mat("#1b2420", 0.3), white: mat("#f4f1ea", 0.4), shoe: mat("#f2f4e8", 0.7), sole: mat("#41524a", 0.9),
  furniture: mat("#9db29f", 0.7), furnitureDark: mat("#7c9787", 0.7), wall: mat("#e7ece0", 0.95),
  towel: mat("#f3eed8", 0.95), mat: mat("#bcd59f", 0.95), pillow: mat("#f6f2e2", 0.95), wood: mat("#d9c9a0", 0.8, { transparent: true, opacity: 0.55 }),
  // Gym equipment.
  steel: mat("#c3cac6", 0.3, { metalness: 0.75 }), iron: mat("#2d3330", 0.55, { metalness: 0.35 }), plate: mat("#26302c", 0.6),
  pad: mat("#34433d", 0.85), frame: mat("#5d6e66", 0.45, { metalness: 0.4 }), cable: mat("#1f2523", 0.5),
};
const ARROW = new MeshBasicMaterial({ color: "#d2581c", transparent: true, depthTest: false });

function mesh(geometry, material, at = [0, 0, 0], scale) {
  const m = new Mesh(geometry, material);
  m.position.set(...at);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const joint = (parent, at = [0, 0, 0]) => {
  const g = new Group();
  g.position.set(...at);
  parent.add(g);
  return g;
};

// ---------- The person ----------
// Faces +Z, Y up, metres. The person's left is +X. Segment lengths:
const L = { thigh: 0.44, shin: 0.42, upper: 0.3, fore: 0.26, hipY: -0.06, hipX: 0.09, ankleUp: 0.085 };
const STAND_Y = -L.hipY + L.thigh + L.shin + L.ankleUp;

function buildHand(wrist, side) {
  const hand = joint(wrist);
  hand.scale.x = side; // mirror for the right hand
  // Palm faces the body (-X for the left hand), thumb forward (+Z), fingers point down (-Y).
  hand.add(mesh(ball(1), M.skin, [0, -0.048, 0.004], [0.018, 0.05, 0.043]));
  const fingers = [];
  [[0.03, 0.044, 0.032], [0.011, 0.048, 0.035], [-0.009, 0.045, 0.032], [-0.027, 0.036, 0.027]].forEach(([z, a, b]) => {
    const base = joint(hand, [0, -0.09, z]);
    base.add(mesh(capsule(0.0088, a - 0.017), M.skin));
    const tip = joint(base, [0, -a + 0.006, 0]);
    tip.add(mesh(capsule(0.0078, b - 0.015), M.skin));
    fingers.push([base, tip]);
  });
  const thumb = joint(hand, [-0.006, -0.025, 0.035]);
  thumb.rotation.set(-0.55, 0, -0.25);
  thumb.add(mesh(capsule(0.011, 0.028), M.skin));
  const thumbTip = joint(thumb, [0, -0.04, 0]);
  thumbTip.add(mesh(capsule(0.0095, 0.018), M.skin));
  return { hand, fingers, thumb, thumbTip };
}

function buildShoe(ankle) {
  const shoe = joint(ankle);
  shoe.rotation.x = -Math.PI / 2;
  const rings = [[0.075, 0.03, 0.034, 0, -0.03], [0.055, 0.045, 0.046, 0, -0.03], [0, 0.048, 0.05, 0, -0.035],
    [-0.08, 0.05, 0.042, 0, -0.045], [-0.15, 0.048, 0.03, 0, -0.054], [-0.19, 0.036, 0.022, 0, -0.058], [-0.205, 0.016, 0.012, 0, -0.06]];
  shoe.add(mesh(loft(rings), M.shoe));
  shoe.add(mesh(loft(rings.map(([y, rx, , x0, z0]) => [y, rx * 1.04, 0.008, x0, -0.078])), M.sole));
  // Ankle collar so the leg sits inside the shoe.
  ankle.add(mesh(loft([[0.035, 0.034, 0.036], [0, 0.04, 0.042], [-0.03, 0.038, 0.04]]), M.skin));
  return shoe;
}

function buildHead(head) {
  const S = M.skin;
  // Skull, jaw and chin, brow ridge and cheekbones.
  head.add(mesh(ball(1), S, [0, 0.112, -0.012], [0.082, 0.1, 0.094]));
  head.add(mesh(ball(1), S, [0, 0.06, 0.022], [0.062, 0.062, 0.07]));
  head.add(mesh(ball(1), S, [0, 0.026, 0.058], [0.026, 0.022, 0.024]));
  head.add(detail(mesh(ball(1), S, [0, 0.127, 0.064], [0.064, 0.012, 0.02])));
  for (const s of [-1, 1]) {
    head.add(detail(mesh(ball(1), S, [s * 0.043, 0.084, 0.06], [0.022, 0.017, 0.022])));
    // Eye: white, iris, and an upper lid that covers the top of the eye.
    head.add(mesh(ball(0.0132), M.white, [s * 0.031, 0.107, 0.0705]));
    head.add(mesh(ball(1), M.iris, [s * 0.031, 0.107, 0.082], [0.0062, 0.0068, 0.003]));
    head.add(mesh(ball(1), M.eye, [s * 0.031, 0.107, 0.0838], [0.003, 0.0033, 0.0015]));
    head.add(detail(mesh(ball(1), S, [s * 0.031, 0.1135, 0.0735], [0.0145, 0.0075, 0.0125])));
    // Eyebrow in two short strokes, and an ear.
    head.add(detail(rod([s * 0.014, 0.1265, 0.0855], [s * 0.032, 0.1305, 0.0845], 0.0026, M.hair)));
    head.add(detail(rod([s * 0.032, 0.1305, 0.0845], [s * 0.05, 0.1265, 0.0755], 0.0023, M.hair)));
    const ear = mesh(ball(1), S, [s * 0.083, 0.1, -0.012], [0.012, 0.027, 0.019]);
    ear.rotation.z = -s * 0.12;
    head.add(ear);
    head.add(detail(mesh(ball(1), M.skinDark, [s * 0.088, 0.099, -0.01], [0.006, 0.014, 0.01])));
    head.add(detail(mesh(ball(1), S, [s * 0.011, 0.078, 0.095], [0.009, 0.007, 0.008])));
  }
  // Nose: bridge, tip and nostrils. Lips.
  head.add(detail(rod([0, 0.118, 0.083], [0, 0.084, 0.104], 0.0085, S)));
  head.add(detail(mesh(ball(0.0115), S, [0, 0.082, 0.104])));
  head.add(detail(mesh(ball(1), M.lips, [0, 0.0585, 0.0865], [0.021, 0.0052, 0.008])));
  head.add(detail(mesh(ball(1), M.lips, [0, 0.0495, 0.0845], [0.018, 0.0062, 0.008])));
  // Short hair: a cap over the top and back, with a little volume on top.
  const cap = mesh(new SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), M.hair, [0, 0.118, -0.014], [0.088, 0.107, 0.101]);
  cap.rotation.x = -0.26;
  head.add(cap);
  head.add(mesh(ball(1), M.hair, [0, 0.178, 0.0], [0.074, 0.04, 0.086]));
}

function buildPerson() {
  const root = new Group();
  const J = { root };
  // Pelvis: shorts with a waistband. The upper body is bare so you can see which muscles and joints move.
  root.add(mesh(loft([[0.03, 0.155, 0.106], [-0.04, 0.168, 0.11, 0, -0.012], [-0.1, 0.162, 0.106, 0, -0.018], [-0.13, 0.11, 0.085, 0, -0.01], [-0.15, 0.04, 0.04]]), M.shorts));
  root.add(mesh(loft([[0.045, 0.151, 0.104], [0.02, 0.156, 0.107]]), M.band));
  // Chest: waist, ribcage and the wide upper back.
  const chest = (J.chest = joint(root, [0, 0.12, 0]));
  chest.add(mesh(loft([[-0.15, 0.145, 0.098], [-0.08, 0.133, 0.091, 0, 0.004], [0.02, 0.141, 0.096, 0, 0.004], [0.1, 0.158, 0.104, 0, 0.006], [0.18, 0.171, 0.101, 0, 0.002],
    [0.245, 0.166, 0.091, 0, -0.004], [0.29, 0.12, 0.072, 0, -0.006], [0.315, 0.05, 0.048]], 28), M.skin));
  for (const s of [-1, 1]) {
    // Chest muscles, the long back muscles beside the spine, and the sides of the upper back.
    const pec = detail(mesh(ball(1), M.skin, [s * 0.066, 0.197, 0.087], [0.074, 0.04, 0.016]));
    pec.rotation.z = s * 0.1;
    chest.add(pec);
    chest.add(detail(mesh(ball(1), M.skin, [s * 0.034, 0.06, -0.074], [0.03, 0.12, 0.022])));
    chest.add(detail(mesh(ball(1), M.skin, [s * 0.12, 0.13, -0.035], [0.05, 0.1, 0.06])));
  }
  chest.add(detail(mesh(ball(1), M.skinDark, [0, -0.07, 0.093], [0.006, 0.008, 0.004])));
  const neck = (J.neck = joint(chest, [0, 0.29, -0.004]));
  neck.add(mesh(loft([[0.11, 0.04, 0.042], [0.05, 0.043, 0.045, 0, 0.004], [-0.02, 0.05, 0.05]]), M.skin));
  for (const s of [-1, 1]) neck.add(detail(rod([s * 0.03, 0.075, -0.005], [s * 0.012, -0.005, 0.04], 0.012, M.skin)));
  const head = (J.head = joint(neck, [0, 0.09, 0.008]));
  buildHead(head);

  for (const [side, s] of [["L", 1], ["R", -1]]) {
    // Shoulder girdle: moves the whole arm and the shoulder blade (back/down, up/forward).
    const girdle = (J["girdle" + side] = joint(chest, [s * 0.155, 0.235, -0.005]));
    // Shoulder blade, collarbone and the muscle from neck to shoulder all move with the girdle.
    const blade = detail(mesh(ball(1), M.skin, [-s * 0.058, -0.072, -0.072], [0.046, 0.062, 0.022]));
    blade.rotation.z = s * 0.22;
    girdle.add(blade);
    girdle.add(detail(rod([-s * 0.13, 0.045, 0.062], [s * 0.025, 0.015, 0.035], 0.0105, M.skin)));
    girdle.add(detail(rod([-s * 0.118, 0.07, -0.022], [s * 0.02, 0.012, -0.012], 0.03, M.skin)));
    const shoulder = (J["shoulder" + side] = joint(girdle, [s * 0.045, 0, 0]));
    shoulder.add(mesh(ball(1), M.skin, [s * 0.002, -0.012, 0], [0.052, 0.062, 0.056]));
    // Upper arm with biceps in front and triceps behind.
    shoulder.add(mesh(loft([[0.0, 0.046, 0.049], [-0.06, 0.048, 0.054, 0, 0.002], [-0.13, 0.045, 0.053, 0, 0.006], [-0.21, 0.04, 0.046, 0, 0.004], [-0.28, 0.035, 0.036], [-0.315, 0.028, 0.028]]), M.skin));
    const elbow = (J["elbow" + side] = joint(shoulder, [0, -L.upper, 0]));
    elbow.add(mesh(ball(1), M.skin, [0, 0, -0.008], [0.033, 0.032, 0.03]));
    elbow.add(mesh(loft([[0.012, 0.034, 0.032], [-0.05, 0.042, 0.038, s * 0.002, 0.004], [-0.13, 0.035, 0.03], [-0.235, 0.025, 0.019], [-0.268, 0.019, 0.015]]), M.skin));
    const wrist = (J["wrist" + side] = joint(elbow, [0, -L.fore, 0]));
    J["hand" + side] = buildHand(wrist, s);

    const hip = (J["hip" + side] = joint(root, [s * L.hipX, L.hipY, 0]));
    hip.add(mesh(loft([[0.04, 0.086, 0.09], [-0.06, 0.09, 0.096, 0, 0.004], [-0.16, 0.085, 0.09, 0, 0.006]]), M.shorts));
    // Thigh: fuller at the top and front, narrowing to the knee.
    hip.add(mesh(loft([[0.03, 0.078, 0.082], [-0.08, 0.083, 0.09, 0, 0.007], [-0.2, 0.075, 0.081, 0, 0.012], [-0.33, 0.06, 0.064, 0, 0.008], [-0.41, 0.05, 0.052], [-0.465, 0.045, 0.047]]), M.skin));
    const knee = (J["knee" + side] = joint(hip, [0, -L.thigh, 0]));
    knee.add(detail(mesh(ball(1), M.skin, [0, 0.006, 0.036], [0.03, 0.034, 0.02])));
    // Shin with the calf muscle bulging behind.
    knee.add(mesh(loft([[0.025, 0.046, 0.049], [-0.05, 0.05, 0.057, 0, -0.008], [-0.12, 0.051, 0.062, 0, -0.018], [-0.2, 0.045, 0.054, 0, -0.014], [-0.32, 0.034, 0.036], [-0.41, 0.029, 0.031]]), M.skin));
    const ankle = (J["ankle" + side] = joint(knee, [0, -L.shin, 0]));
    buildShoe(ankle);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = !o.userData.detail; });
  return J;
}

// ---------- Posing ----------
// Pose angles are in degrees, named the way a physio would: flex(ion), abd(uction), rot(ation, + = outward).
function applyPose(J, P) {
  J.root.position.set(...(P.root ?? [0, STAND_Y, 0]));
  if (P.side) {
    // Lying on the right side, left side up, head toward -Z, facing -X.
    J.root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0)));
    // lift raises the head end (side plank).
    if (P.lift) J.root.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rad(P.lift)));
  } else J.root.rotation.set(rad(P.tilt ?? 0), rad(P.turn ?? 0), rad(P.roll ?? 0), "YXZ");
  const [sf = 0, ss = 0, st = 0] = P.spine ?? [];
  J.chest.rotation.set(rad(sf), rad(st), rad(ss));
  J.neck.rotation.set(rad((P.neck ?? 0) * 0.5), 0, 0);
  J.head.rotation.set(rad((P.neck ?? 0) * 0.5 + (P.nod ?? 12)), rad(P.headTurn ?? 0), 0);
  J.root.updateMatrixWorld(true);
  for (const [side, s] of [["L", 1], ["R", -1]]) {
    const S = P[side] ?? {};
    const [up = 0, back = 0] = S.girdle ?? [];
    J["girdle" + side].position.set(s * (0.155 - back * 0.004), 0.235 + up * 0.01, -0.005 - back * 0.01);
    const [flex = 0, abd = 0, rot = 0] = S.sh ?? [0, 6, 0];
    J["shoulder" + side].rotation.set(-rad(flex), s * rad(rot), s * rad(abd), "ZXY");
    J["elbow" + side].rotation.set(-rad(S.elbow ?? 8), 0, 0);
    J["wrist" + side].rotation.set(rad(S.wristFlex ?? 0), s * rad(S.turn ?? 0), 0);
    const curl = rad(S.curl ?? 22);
    for (const [base, tip] of J["hand" + side].fingers) { base.rotation.z = -curl; tip.rotation.z = -curl * 1.1; }
    J["hand" + side].thumbTip.rotation.z = -curl * 0.6;
    if (S.sharedWeight) {
      const upper = new Vector3(-s * 0.085, Math.sqrt(L.upper ** 2 - 0.085 ** 2), 0);
      const radius = Math.sqrt(L.fore ** 2 - 0.06 ** 2);
      const target = J["shoulder" + side].getWorldPosition(new Vector3()).add(upper)
        .add(new Vector3(-s * 0.06, radius * Math.cos(rad(S.elbow)), -radius * Math.sin(rad(S.elbow))));
      armReach(J, side, target.toArray(), upper.toArray());
    }
    if (S.flyAngle !== undefined) {
      // Sweep both segments around the shoulder. A straight interpolation of
      // wrist targets folds the elbow inward halfway through a fly.
      const axis = new Vector3(0, ...S.flyAxis).normalize();
      const segment = (angle, length) => axis.clone().multiplyScalar(length * Math.cos(rad(angle)))
        .add(new Vector3(s * length * Math.sin(rad(angle)), 0, 0));
      const upper = segment(S.flyAngle + 10, L.upper);
      const target = J["shoulder" + side].getWorldPosition(new Vector3())
        .add(upper).add(segment(S.flyAngle - 10, L.fore));
      armReach(J, side, target.toArray(), upper.toArray());
    }
    if (S.pressAngle !== undefined) {
      // Trace an upper-arm arc and stack the forearm above the elbow throughout.
      const elevation = rad(S.pressAngle);
      const spread = L.upper * Math.cos(elevation);
      const upper = new Vector3(s * spread * .8, L.upper * Math.sin(elevation), spread * .6);
      const target = J["shoulder" + side].getWorldPosition(new Vector3()).add(upper);
      target.y += L.fore;
      armReach(J, side, target.toArray(), upper.toArray());
    }
    if (S.hand) armTo(J, side, S.hand);
    if (S.reach && S.barGrip === undefined) armReach(J, side, S.reach, S.pole ?? [0, -1, -1], S.frame);
    if (S.pressAngle !== undefined || S.fixedGrip) {
      // The handle follows the palm, with the hand aligned to the vertical forearm.
      const grip = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s * Math.PI / 2);
      grip.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI));
      J["wrist" + side].quaternion.copy(J["elbow" + side].getWorldQuaternion(new Quaternion()).invert().multiply(grip));
    }
    if (S.barGrip !== undefined) {
      // Lock the palm to a bar carried by the torso, including the palm offset.
      const q = J[S.frame].getWorldQuaternion(new Quaternion())
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s * Math.PI / 2))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rad(S.barGrip)));
      const offset = new Vector3(s * GRIP[0], GRIP[1], GRIP[2]).applyQuaternion(q);
      const target = J[S.frame].localToWorld(new Vector3(...S.reach)).sub(offset);
      const pole = new Vector3(...S.pole).applyQuaternion(J[S.frame].getWorldQuaternion(new Quaternion()));
      armReach(J, side, target.toArray(), pole.toArray());
      J["wrist" + side].quaternion.copy(J["elbow" + side].getWorldQuaternion(new Quaternion()).invert().multiply(q));
    }
    if (S.palmDown) {
      // Extend fingers along the floor with the palm facing down.
      const palm = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -s * Math.PI / 2));
      J["wrist" + side].quaternion.copy(J["elbow" + side].getWorldQuaternion(new Quaternion()).invert().multiply(palm));
    }
    const [hf = 0, ha = 0, hr = 0] = S.hip ?? [];
    J["hip" + side].rotation.set(-rad(hf), s * rad(hr), s * rad(ha), "ZXY");
    J["knee" + side].rotation.set(rad(S.knee ?? 0), 0, 0);
    J["ankle" + side].rotation.set(rad(S.ankle ?? 0), 0, 0);
    if (S.clam !== undefined) {
      // Rotate the bent leg around the hip-to-ankle line, keeping the heels together.
      const hip = J["hip" + side];
      const axis = J["ankle" + side].getWorldPosition(new Vector3())
        .sub(hip.getWorldPosition(new Vector3())).normalize()
        .applyQuaternion(J.root.getWorldQuaternion(new Quaternion()).invert());
      hip.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, rad(S.clam)));
    }
    if (S.foot) legToFloor(J, side, S.foot, P);
  }
  J.root.updateMatrixWorld(true);
}
// Two-bone arm IK in the arm's plane: put the wrist at a point, elbow pointing back.
function armTo(J, side, target) {
  J["girdle" + side].updateMatrixWorld(true);
  const local = J["girdle" + side].worldToLocal(new Vector3(...target)).sub(J["shoulder" + side].position);
  const dy = local.y, dz = local.z;
  const D = Math.min(Math.hypot(dy, dz, local.x * 0.3), L.upper + L.fore - 1e-4);
  const phi = Math.atan2(dz, -dy);
  const elbow = Math.PI - Math.acos((L.upper ** 2 + L.fore ** 2 - D * D) / (2 * L.upper * L.fore));
  const flex = phi - Math.acos((L.upper ** 2 + D * D - L.fore ** 2) / (2 * L.upper * D));
  J["shoulder" + side].rotation.x = -flex;
  J["elbow" + side].rotation.x = -elbow;
}
// Solve both leg segments in the plane of the planted foot and knee.
// A sagittal-only solve lets the feet slide sideways during a squat.
function legToFloor(J, side, target, P) {
  const spec = P[side];
  const heel = rad(spec.heel ?? 0), pitch = rad(spec.footPitch ?? 0);
  const yaw = (side === "L" ? 1 : -1) * rad(spec.hip?.[2] ?? 0);
  const up = new Vector3(0, 1, 0);
  const forward = new Vector3(0, 0, 1).applyAxisAngle(up, yaw);
  // Pivot the shoe on the front of its sole during heel raises.
  const point = new Vector3(...target).addScaledVector(forward,
    0.19 * (1 - Math.cos(heel)) + L.ankleUp * Math.sin(heel));
  point.y += 0.19 * Math.sin(heel) - L.ankleUp * (1 - Math.cos(heel));
  const hip = J["hip" + side], knee = J["knee" + side];
  const line = point.sub(hip.getWorldPosition(new Vector3()));
  const d = Math.max(0.021, Math.min(line.length(), L.thigh + L.shin - 0.0001));
  line.normalize();
  // Use the foot's lateral axis so a deep hip hinge cannot reverse the knee.
  const lateral = new Vector3().crossVectors(up, forward);
  const pole = new Vector3().crossVectors(line, lateral).normalize();
  const cos = (L.thigh ** 2 + d ** 2 - L.shin ** 2) / (2 * L.thigh * d);
  const y = line.multiplyScalar(-cos).addScaledVector(pole, -Math.sqrt(1 - cos ** 2));
  const x = new Vector3().crossVectors(y, pole).normalize();
  const world = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
  hip.quaternion.copy(J.root.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  knee.rotation.x = Math.acos((d ** 2 - L.thigh ** 2 - L.shin ** 2) / (2 * L.thigh * L.shin));
  const shoe = new Quaternion().setFromAxisAngle(up, yaw)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), heel + pitch));
  J["ankle" + side].quaternion.copy(knee.getWorldQuaternion(new Quaternion()).invert().multiply(shoe));
}
// Two-bone arm IK in 3D: put the wrist at a point, with the elbow bending toward the pole direction.
// frame names a joint the target and pole are given in (for a bar resting on the back, say).
function armReach(J, side, target, pole, frame) {
  const shoulder = J["shoulder" + side], parent = J["girdle" + side];
  parent.updateMatrixWorld(true);
  const T = new Vector3(...target), P = new Vector3(...pole);
  if (frame) {
    J[frame].updateMatrixWorld(true);
    J[frame].localToWorld(T);
    P.applyQuaternion(J[frame].getWorldQuaternion(new Quaternion()));
  }
  const S = shoulder.getWorldPosition(new Vector3());
  const a = L.upper, b = L.fore;
  const t = T.sub(S);
  const D = Math.min(Math.max(t.length(), 0.08), a + b - 1e-4);
  t.normalize();
  P.addScaledVector(t, -P.dot(t));
  if (P.lengthSq() < 1e-8) P.set(0, 0, -1).addScaledVector(t, -t.z);
  P.normalize();
  const alpha = Math.acos(Math.min(1, Math.max(-1, (a * a + D * D - b * b) / (2 * a * D))));
  const u = t.clone().multiplyScalar(Math.cos(alpha)).addScaledVector(P, Math.sin(alpha));
  const w = t.clone().multiplyScalar(D).addScaledVector(u, -a);
  const f = w.addScaledVector(u, -w.dot(u));
  if (f.lengthSq() < 1e-8) f.copy(P).negate();
  f.normalize();
  const Y = u.clone().negate();
  const X = new Vector3().crossVectors(Y, f);
  const world = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, Y, f));
  shoulder.quaternion.copy(parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  const elbow = Math.PI - Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - D * D) / (2 * a * b))));
  J["elbow" + side].rotation.set(-elbow, 0, 0);
}

// Every pose starts from these, so a value left out of one pose never carries over from the last.
const SIDE_DEFAULTS = { sh: [0, 6, 0], elbow: 8, turn: 0, wristFlex: 0, curl: 22, girdle: [0, 0], hip: [0, 0, 0], knee: 0, ankle: 0, heel: 0 };
const withDefaults = (P) => ({ tilt: 0, turn: 0, roll: 0, lift: 0, spine: [0, 0, 0], neck: 0, nod: 12, headTurn: 0, ...P,
  L: { ...SIDE_DEFAULTS, ...P.L }, R: { ...SIDE_DEFAULTS, ...P.R } });

function mix(a, b, t) {
  // A hand or foot target present in only one pose switches at the halfway point.
  if (a === undefined || b === undefined) return t < 0.5 ? a : b;
  if (typeof a === "number") return lerp(a, b, t);
  if (Array.isArray(a)) return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => lerp(a[i] ?? 0, b[i] ?? 0, t));
  if (a && typeof a === "object") {
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = mix(a[k], b[k], t);
    return out;
  }
  return a;
}
function keyframes(keys, t) {
  if (keys.length === 1) return keys[0];
  if (t >= 1) return keys.at(-1);
  const span = Math.max(0, t) * (keys.length - 1);
  const i = Math.floor(span);
  return mix(keys[i], keys[i + 1], span - i);
}

// ---------- Props and markers ----------
function chair(z = -0.02, seat = 0.46, back = true) {
  const g = new Group();
  g.add(mesh(new BoxGeometry(0.46, 0.04, 0.44), M.furnitureDark, [0, seat - 0.02, z]));
  for (const x of [-0.2, 0.2]) for (const dz of [-0.19, 0.19]) g.add(mesh(new CylinderGeometry(0.016, 0.016, seat - 0.04, 10), M.furniture, [x, (seat - 0.04) / 2, z + dz]));
  if (back) {
    g.add(mesh(new BoxGeometry(0.44, 0.26, 0.03), M.furniture, [0, seat + 0.3, z - 0.22]));
    for (const x of [-0.2, 0.2]) g.add(mesh(new CylinderGeometry(0.015, 0.015, 0.42, 10), M.furniture, [x, seat + 0.2, z - 0.22]));
  }
  return g;
}
const box = (x0, x1, y0, y1, z0, z1, material) => mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
const wallBox = (x0, x1, z0, z1, h = 2.1) => box(x0, x1, 0, h, z0, z1, M.wall);
const floorMat = (z0, z1) => mesh(new BoxGeometry(0.72, 0.012, z1 - z0), M.mat, [0, 0.006, (z0 + z1) / 2]);
function counter(x0, x1, z0, z1, top = 0.9) {
  const g = new Group();
  g.add(box(x0 + 0.03, x1 - 0.03, 0, top - 0.04, z0 + 0.03, z1 - 0.03, M.wall));
  g.add(box(x0, x1, top - 0.04, top, z0, z1, M.furnitureDark));
  return g;
}
function table(x0, x1, z0, z1, top) {
  const g = new Group();
  g.add(box(x0, x1, top - 0.03, top, z0, z1, M.furnitureDark));
  for (const x of [x0 + 0.04, x1 - 0.04]) for (const z of [z0 + 0.04, z1 - 0.04]) g.add(mesh(new CylinderGeometry(0.016, 0.016, top - 0.03, 10), M.furniture, [x, (top - 0.03) / 2, z]));
  return g;
}
function roll(at, axis, r = 0.03, length = 0.13) {
  const m = mesh(new CylinderGeometry(r, r, length, 18), M.towel, at);
  if (axis === "x") m.rotation.z = Math.PI / 2;
  if (axis === "z") m.rotation.x = Math.PI / 2;
  return m;
}
const group = (...items) => { const g = new Group(); g.add(...items); return g; };
const lyingProps = () => group(floorMat(-0.98, 0.95), mesh(ball(1), M.pillow, [0, 0.03, -0.72], [0.2, 0.035, 0.13]));

function spriteTexture(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  draw(c.getContext("2d"));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const glowTexture = () => spriteTexture((g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,170,60,0.95)"); r.addColorStop(0.45, "rgba(250,150,50,0.5)"); r.addColorStop(1, "rgba(250,150,50,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const jointTexture = () => spriteTexture((g) => {
  g.fillStyle = "#193f35"; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#d2eb8f"; g.beginPath(); g.arc(64, 64, 36, 0, Math.PI * 2); g.fill();
});
function arrowMesh() {
  const g = new Group();
  const shaft = new Mesh(new CylinderGeometry(0.011, 0.011, 1, 12), ARROW);
  const head = new Mesh(new ConeGeometry(0.03, 0.06, 16), ARROW);
  shaft.renderOrder = head.renderOrder = 9;
  g.add(shaft, head);
  g.userData = { shaft, head };
  return g;
}
function placeArrow(arrow, from, dir, length, opacity) {
  const d = new Vector3(...dir).normalize();
  arrow.position.copy(from);
  arrow.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d);
  const shaft = Math.max(0.01, length - 0.06);
  arrow.userData.shaft.scale.y = shaft;
  arrow.userData.shaft.position.y = shaft / 2;
  arrow.userData.head.position.y = shaft + 0.03;
  arrow.visible = opacity > 0.02;
  ARROW.opacity = opacity;
}

// ---------- Exercises ----------
// Each: camera (view direction from the target, target point, width × height to fit), props, poses over t,
// and optional key joint, effort glow and arrows (points given on a joint, in that joint's frame).
const MAT = 0.012;
// Merge pose parts; L and R are merged one level deeper.
const merge = (...parts) => parts.reduce((a, b) => ({ ...a, ...b, L: { ...a.L, ...b.L }, R: { ...a.R, ...b.R } }), {});
const both = (spec) => ({ L: { ...spec }, R: { ...spec } });
const SEATED = { root: [0, 0.6, 0] };
const seatedFeet = (z = 0.42) => ({ L: { foot: [0.1, L.ankleUp, z] }, R: { foot: [-0.1, L.ankleUp, z] } });
const handsOnThighs = { L: { sh: [0, 6, -18], hand: [0.15, 0.61, 0.31], turn: -70 }, R: { sh: [0, 6, -18], hand: [-0.15, 0.61, 0.31], turn: -70 } };
const relaxed = both({ sh: [2, 7], elbow: 10, curl: 25 });
const SUPINE = { root: [0, 0.112, 0], tilt: -90, neck: 8 };
const supineArms = both({ sh: [0, 10], elbow: 0, curl: 12 });
const supineFeet = (left = 0.44, right = 0.44) => ({ L: { foot: [0.11, L.ankleUp + MAT, left] }, R: { foot: [-0.11, L.ankleUp + MAT, right] } });
// Elbow bent to 90 degrees at the side, forearm forward, for the shoulder presses.
const pressArm = (extra = {}) => ({ sh: [0, 3, 0], elbow: 90, curl: 80, ...extra });
const sideView = (target, size) => ({ dir: [1, 0.2, 0.3], target, size });
const lyingView = { dir: [1, 0.85, 0.45], target: [0, 0.2, -0.04], size: [1.8, 0.9] };

// Each: camera (view direction from the target, target point, width × height to fit), props, poses over t,
// and optional key joint, effort glow and arrows (points given on a joint, in that joint's frame).
const EX = {
  0: { // Chair rise
    camera: { dir: [1, 0.32, 0.62], target: [0, 0.82, 0.16], size: [1.25, 1.95] },
    props: () => chair(),
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge(SEATED, seatedFeet(0.4), handsOnThighs),
      merge({ root: [0, 0.63, 0.1], tilt: 36, neck: -22 }, seatedFeet(0.4),
        { L: { sh: [0, 6, -18], hand: [0.15, 0.6, 0.42], turn: -70 }, R: { sh: [0, 6, -18], hand: [-0.15, 0.6, 0.42], turn: -70 } }),
      merge({ root: [0, STAND_Y - 0.02, 0.34] }, seatedFeet(0.4),
        { L: { sh: [0, 6, -18], hand: [0.2, 0.78, 0.37], turn: 0, curl: 25 }, R: { sh: [0, 6, -18], hand: [-0.2, 0.78, 0.37], turn: 0, curl: 25 } }),
    ],
  },
  1: { // Seated heel lift
    camera: { dir: [1, 0.25, 0.55], target: [0, 0.6, 0.2], size: [1.0, 1.3] },
    props: () => chair(),
    key: ["ankleL", [0, 0, 0]],
    poses: [
      merge(SEATED, seatedFeet(), handsOnThighs, both({ heel: 0 })),
      merge(SEATED, seatedFeet(), handsOnThighs, both({ heel: 30 })),
    ],
  },
  2: { // Standing side lift, holding a counter with the right hand
    view: "front",
    camera: { dir: [0.22, 0.16, 1], target: [-0.12, 0.95, 0], size: [1.55, 2.0] },
    props: () => counter(-0.95, -0.5, -0.35, 0.35, 0.9),
    key: ["hipL", [0, 0, 0.02]],
    poses: [
      merge(relaxed, { R: { sh: [0, 38], elbow: 14, curl: 30 }, L: { hip: [0, 0] } }),
      merge(relaxed, { R: { sh: [0, 38], elbow: 14, curl: 30 }, L: { hip: [0, 24] } }),
    ],
  },
  3: { // Supported elbow bend
    closeUp: true,
    camera: { dir: [1, 0.2, 0.75], target: [0.06, 0.85, 0.12], size: [0.95, 1.25] },
    props: () => group(chair(), mesh(ball(1), M.pillow, [0.22, 0.56, -0.02], [0.075, 0.075, 0.12])),
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(SEATED, seatedFeet(), handsOnThighs, { L: { sh: [0, 4], hand: undefined, elbow: 25, turn: 80, curl: 18 } }),
      merge(SEATED, seatedFeet(), handsOnThighs, { L: { sh: [0, 4], hand: undefined, elbow: 130, turn: 80, curl: 18 } }),
    ],
  },
  4: { // Forearm turn, forearm resting on a table
    view: "front",
    closeUp: true,
    camera: { dir: [0.45, 0.32, 1], target: [0.14, 0.76, 0.32], size: [0.75, 0.85] },
    props: () => group(chair(), table(-0.45, 0.45, 0.07, 0.52, 0.62), box(0.14, 0.29, 0.62, 0.645, 0.08, 0.38, M.towel)),
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(SEATED, seatedFeet(), both({ sh: [20, 4], elbow: 70, curl: 18, turn: 0 })),
      merge(SEATED, seatedFeet(), both({ sh: [20, 4], elbow: 70, curl: 18 }), { L: { turn: 88 } }),
    ],
  },
  5: { // Seated knee extension
    camera: { dir: [1, 0.22, 0.3], target: [0, 0.62, 0.3], size: [1.3, 1.35] },
    props: () => chair(),
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge(SEATED, seatedFeet(), handsOnThighs, { L: { foot: undefined, hip: [90], knee: 86, ankle: -2 } }),
      merge(SEATED, seatedFeet(), handsOnThighs, { L: { foot: undefined, hip: [90], knee: 8, ankle: -18 } }),
    ],
  },
  6: { // Shoulder blade setting, seen from behind
    view: "back",
    camera: { dir: [-0.62, 0.28, -1], target: [0, 0.8, 0.08], size: [1.05, 1.6] },
    props: () => chair(-0.02, 0.46, false),
    glow: ["chest", [0, 0.17, -0.12]],
    arrows: [["chest", [0.13, 0.3, -0.12], [-0.45, -0.9, -0.1]], ["chest", [-0.13, 0.3, -0.12], [0.45, -0.9, -0.1]]],
    poses: [
      // Arms hang relaxed at the sides so the whole arm and the shoulder blades stay in view from behind.
      merge(SEATED, seatedFeet(), both({ sh: [2, 13], elbow: 8, curl: 28, girdle: [0, 0] })),
      merge(SEATED, { spine: [-3] }, seatedFeet(), both({ sh: [0, 11], elbow: 6, curl: 28, girdle: [-1.9, 3.3] })),
    ],
  },
  7: { // Outward press at the wall, facing you; the left arm presses into the wall
    view: "front",
    camera: { dir: [-0.38, 0.16, 1], target: [0.06, 0.98, 0.05], size: [0.95, 2.0] },
    props: () => group(wallBox(0.262, 0.34, -0.45, 0.55), roll([0.152, 1.08, 0], "z")),
    glow: ["shoulderL", [0.01, -0.02, -0.06]],
    arrows: [["wristL", [0.05, -0.07, 0], [1, 0, 0]]],
    poses: [
      merge(relaxed, { L: pressArm({ curl: 55 }) }),
      merge(relaxed, { L: pressArm({ curl: 55 }) }),
    ],
  },
  8: { // Inward press at the door frame: palm presses in against the frame
    view: "front",
    camera: { dir: [0.42, 0.18, 1], target: [0.06, 0.98, 0.08], size: [0.95, 2.0] },
    props: () => group(box(0.135, 0.195, 0, 2.05, 0.2, 0.46, M.wood), roll([0.152, 1.08, 0], "z")),
    glow: ["shoulderL", [-0.01, -0.03, 0.05]],
    arrows: [["wristL", [-0.04, -0.07, 0], [-1, 0, 0]]],
    poses: [
      merge(relaxed, { L: pressArm({ curl: 12 }) }),
      merge(relaxed, { L: pressArm({ curl: 12 }) }),
    ],
  },
  9: { // Forward press: fist pushes forward into the wall in front
    camera: sideView([0.05, 1.0, 0.1], [0.95, 2.0]),
    props: () => wallBox(-0.45, 0.5, 0.335, 0.42),
    glow: ["shoulderL", [0, -0.03, 0.05]],
    arrows: [["wristL", [0, -0.05, 0.05], [0, 0, 1]]],
    poses: [
      merge(relaxed, { L: pressArm() }),
      merge(relaxed, { L: pressArm() }),
    ],
  },
  10: { // Backward press: elbow pushes back into the wall behind
    camera: sideView([0.0, 1.0, -0.02], [0.95, 2.0]),
    props: () => group(wallBox(-0.45, 0.5, -0.24, -0.135), roll([0.2, 1.08, -0.112], "x", 0.022, 0.1)),
    glow: ["shoulderL", [0, -0.02, -0.06]],
    arrows: [["elbowL", [0, 0.02, -0.05], [0, 0, -1]]],
    poses: [
      merge(relaxed, { L: pressArm({ sh: [-12, 3, 0], elbow: 102 }) }),
      merge(relaxed, { L: pressArm({ sh: [-12, 3, 0], elbow: 102 }) }),
    ],
  },
  11: { // Side press: elbow pushes out into the wall at the side
    view: "front",
    camera: { dir: [-0.38, 0.16, 1], target: [0.06, 0.98, 0.05], size: [0.95, 2.0] },
    props: () => group(wallBox(0.31, 0.39, -0.45, 0.55), roll([0.29, 1.07, -0.005], "y", 0.022, 0.1)),
    glow: ["shoulderL", [0.03, 0.02, 0]],
    arrows: [["elbowL", [0.05, 0.03, 0], [1, 0, 0]]],
    poses: [
      merge(relaxed, { L: pressArm({ sh: [0, 6, 0] }) }),
      merge(relaxed, { L: pressArm({ sh: [0, 6, 0] }) }),
    ],
  },
  12: { // Knee press into a towel roll, lying on the back
    camera: { dir: [1, 0.75, 0.15], target: [0, 0.16, 0.08], size: [1.9, 0.8] },
    props: () => group(lyingProps(), roll([0.11, 0.05, 0.5], "x", 0.038, 0.16)),
    key: ["kneeL", [0, 0, 0.05]],
    glow: ["hipL", [0, -0.26, 0.09]],
    arrows: [["kneeL", [0, 0.02, 0.13], [0, -1, 0]]],
    poses: [
      merge(SUPINE, supineArms, supineFeet(), { L: { foot: undefined, hip: [6], knee: 13, ankle: -4 } }),
      merge(SUPINE, supineArms, supineFeet(), { L: { foot: undefined, hip: [2], knee: 5, ankle: -12 } }),
    ],
  },
  13: { // Bridge
    camera: lyingView,
    props: lyingProps,
    key: ["hipL", [0, 0, 0]],
    poses: [
      merge(SUPINE, supineArms, supineFeet()),
      merge({ root: [0, 0.30, -0.06], tilt: -120, neck: 34 }, both({ sh: [-30, 10], elbow: 0, curl: 12 }), supineFeet()),
    ],
  },
  14: { // Clamshell: lying on the right side, the top knee opens, feet stay together
    view: "front",
    camera: { dir: [-1, 0.75, 0.55], target: [0, 0.22, 0.05], size: [1.5, 0.95] },
    props: () => group(floorMat(-0.98, 0.95), mesh(ball(1), M.pillow, [0.02, 0.06, -0.62], [0.13, 0.06, 0.12])),
    key: ["kneeL", [0, 0, 0.04]],
    poses: [
      merge({ root: [0, 0.2, 0], side: true, spine: [0, -10] }, { R: { hip: [45], knee: 85, sh: [95, 0], elbow: 100, curl: 30 }, L: { hip: [45, -12], clam: 0, knee: 85, sh: [40, 0], elbow: 60, curl: 20 } }),
      merge({ root: [0, 0.2, 0], side: true, spine: [0, -10] }, { R: { hip: [45], knee: 85, sh: [95, 0], elbow: 100, curl: 30 }, L: { hip: [45, -12], clam: -34, knee: 85, sh: [40, 0], elbow: 60, curl: 20 } }),
    ],
  },
  15: { // Supported single-leg balance at a counter
    camera: sideView([0.0, 0.95, 0.22], [1.25, 2.0]),
    props: () => counter(-0.5, 0.5, 0.42, 0.85, 0.9),
    key: ["kneeR", [0, 0, 0.05]],
    poses: [
      merge({ L: { hand: [0.18, 0.92, 0.47], curl: 30 }, R: { hand: [-0.18, 0.92, 0.47], curl: 30, knee: 4 } }),
      merge({ L: { hand: [0.18, 0.92, 0.47], curl: 30, hip: [10], knee: 75 }, R: { hand: [-0.18, 0.92, 0.47], curl: 30, knee: 6 } }),
    ],
  },
  16: { // Shallow wall sit
    camera: sideView([0.0, 0.88, 0.08], [1.05, 1.95]),
    props: () => wallBox(-0.5, 0.5, -0.3, -0.16),
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge({ root: [0, STAND_Y - 0.095, -0.02] }, seatedFeet(0.36), relaxed),
      merge({ root: [0, 0.78, -0.02] }, seatedFeet(0.36), relaxed),
    ],
  },
  17: { // Heel slide with core brace
    camera: lyingView,
    props: lyingProps,
    key: ["chest", [0, -0.08, 0.1]],
    poses: [
      merge(SUPINE, supineArms, supineFeet(0.44, 0.44)),
      merge(SUPINE, supineArms, supineFeet(0.84, 0.44)),
    ],
  },
  18: { // Chin nod
    closeUp: true,
    camera: { dir: [1, 0.6, 0.12], target: [0, 0.14, -0.45], size: [1.05, 0.55] },
    props: lyingProps,
    key: ["neck", [0, 0.04, 0]],
    poses: [
      merge(SUPINE, { nod: 0 }, supineArms, supineFeet()),
      merge(SUPINE, { nod: 20 }, supineArms, supineFeet()),
    ],
  },
};

// ---------- Gym equipment ----------
// The hand closes around this point (in hand space: palm side, inside the curled fingers).
const GRIP = [-0.03, -0.085, 0.004];
const gripOf = (J, side) => J["hand" + side].hand.localToWorld(new Vector3(...GRIP));
const cyl = (r, length, material, seg = 18) => mesh(new CylinderGeometry(r, r, length, seg), material);
// A barbell along X: bar, sleeves and plates (plate radius 0 for a bare bar).
function barbellObj({ length = 1.9, plate = 0.225, ez = false } = {}) {
  const g = new Group();
  const bar = cyl(0.0135, length, M.steel, 12);
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  if (plate) {
    const inner = Math.min(0.62, length / 2 - 0.22);
    for (const s of [-1, 1]) {
      const sleeve = cyl(0.025, length / 2 - inner, M.steel, 14);
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.x = s * (inner + (length / 2 - inner) / 2);
      const collar = cyl(0.04, 0.03, M.steel, 16);
      collar.rotation.z = Math.PI / 2;
      collar.position.x = s * inner;
      const disc = cyl(plate, 0.05, M.plate, 32);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = s * (inner + 0.045);
      g.add(sleeve, collar, disc);
    }
  }
  if (ez) for (const s of [-1, 1]) { const knurl = cyl(0.016, 0.12, M.iron, 12); knurl.rotation.z = Math.PI / 2; knurl.position.x = s * 0.15; g.add(knurl); }
  return g;
}
// A dumbbell along Z: handle and two hexagonal heads.
function dumbbellObj(head = 0.05) {
  const g = new Group();
  const handle = cyl(0.016, 0.14, M.steel, 12);
  handle.rotation.x = Math.PI / 2;
  g.add(handle);
  for (const s of [-1, 1]) {
    const end = cyl(head, 0.075, M.iron, 6);
    end.rotation.x = Math.PI / 2;
    end.position.z = s * 0.108;
    g.add(end);
  }
  return g;
}
// Put an object whose long axis is X between two world points.
function placeBetween(obj, a, b) {
  obj.position.copy(a).add(b).multiplyScalar(0.5);
  obj.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), b.clone().sub(a).normalize());
}
// A cable or rope from a fixed pulley to a moving point.
function cableTo(obj, from, to) {
  const d = to.clone().sub(from);
  obj.position.copy(from).addScaledVector(d, 0.5);
  obj.scale.set(1, Math.max(0.001, d.length()), 1);
  obj.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
}
// Gear parts. Each adds objects to the scene or to a joint, and may update after every pose.
const dumbbells = (sides = "LR", head) => (J, out) => {
  for (const side of sides) {
    const db = dumbbellObj(head);
    db.position.set(...GRIP);
    out.attach.push([J["hand" + side].hand, db]);
  }
};
const barInHands = (opts) => (J, out) => {
  const bar = barbellObj(opts);
  out.scene.push(bar);
  out.updates.push(() => placeBetween(bar, gripOf(J, "R"), gripOf(J, "L")));
};
const barOn = (joint, at, opts) => (J, out) => {
  const bar = barbellObj(opts);
  bar.position.set(...at);
  out.attach.push([J[joint], bar]);
};
// One dumbbell held upright in both hands (overhead triceps extension).
const dumbbellBothHands = () => (J, out) => {
  const db = dumbbellObj(0.055);
  out.scene.push(db);
  out.updates.push(() => {
    const grip = gripOf(J, "L").add(gripOf(J, "R")).multiplyScalar(0.5);
    const wrist = J.wristL.getWorldPosition(new Vector3()).add(J.wristR.getWorldPosition(new Vector3())).multiplyScalar(0.5);
    const along = grip.clone().sub(wrist).normalize();
    db.position.copy(grip).addScaledVector(along, 0.07);
    db.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), along);
  });
};
const dumbbellOn = (joint, at, axis = "y") => (J, out) => {
  const db = dumbbellObj(0.06);
  db.position.set(...at);
  if (axis === "y") db.rotation.x = Math.PI / 2;
  out.attach.push([J[joint], db]);
};
// Cables from a pulley to the left grip, right grip, or the point between them.
const cables = (from, to = ["mid"]) => (J, out) => {
  const start = new Vector3(...from);
  for (const where of to) {
    const line = cyl(0.0045, 1, M.cable, 6);
    line.castShadow = false;
    out.scene.push(line);
    out.updates.push(() => {
      const end = where === "mid" ? gripOf(J, "L").add(gripOf(J, "R")).multiplyScalar(0.5) : gripOf(J, where);
      cableTo(line, start, end);
    });
  }
};
// A padded roller fixed to a joint (leg machines), with the lever arm to the machine's pivot.
const roller = (joint, at, length = 0.36, pivot) => (J, out) => {
  const g = new Group();
  const pad = cyl(0.045, length, M.pad, 18);
  pad.rotation.z = Math.PI / 2;
  pad.position.set(...at);
  g.add(pad);
  if (pivot) g.add(rod(pivot, [pivot[0], at[1], at[2]], 0.018, M.frame));
  out.attach.push([J[joint], g]);
};
// The leg press footplate follows the feet along the sled rail.
const footplate = (rail) => (J, out) => {
  const r = new Vector3(...rail).normalize();
  const g = group(box(-0.3, 0.3, -0.3, 0.3, 0, 0.04, M.frame));
  out.scene.push(g);
  out.updates.push(() => {
    const mid = J.ankleL.getWorldPosition(new Vector3()).add(J.ankleR.getWorldPosition(new Vector3())).multiplyScalar(0.5);
    g.position.copy(mid).addScaledVector(r, 0.085);
    g.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), r);
  });
};

// ---------- Gym furniture ----------
// A flat bench: long axis along Z from a0 to a1 centred on x = c, or along X (across) centred on z = c.
function bench(a0, a1, top = 0.45, c = 0, across = false) {
  const g = new Group();
  const part = (u0, u1, y0, y1, v0, v1, material) => (across ? box(u0, u1, y0, y1, v0, v1, material) : box(v0, v1, y0, y1, u0, u1, material));
  g.add(part(a0, a1, top - 0.06, top, c - 0.15, c + 0.15, M.pad));
  g.add(part(a0 + 0.04, a1 - 0.04, top - 0.1, top - 0.06, c - 0.05, c + 0.05, M.frame));
  for (const u of [a0 + 0.1, a1 - 0.1]) {
    g.add(part(u - 0.025, u + 0.025, 0.03, top - 0.1, c - 0.025, c + 0.025, M.frame));
    g.add(part(u - 0.03, u + 0.03, 0, 0.03, c - 0.2, c + 0.2, M.frame));
  }
  return g;
}
// A padded back rest from a hinge point, leaning back by angle degrees from upright.
function backPad(hinge, angle, length = 0.85, width = 0.3) {
  const g = new Group();
  const pad = box(-width / 2, width / 2, 0, length, -0.06, 0, M.pad);
  g.add(pad);
  g.position.set(...hinge);
  g.rotation.x = -rad(angle);
  return g;
}
const uprightBench = (back = 8) => group(bench(-0.18, 0.28, 0.45), backPad([0, 0.45, -0.16], back, 0.75), box(-0.03, 0.03, 0, 0.45, -0.2, -0.14, M.frame));
const inclineBench = (angle) => group(bench(-0.12, 0.3, 0.43), backPad([0, 0.45, -0.1], angle, 0.95),
  box(-0.03, 0.03, 0, 0.62, -0.32 - 0.1, -0.26 - 0.1, M.frame));
// A cable column with a pulley; returns the column and the pulley point.
function column(x, z, pulleyY, toward = [0, 0, 1]) {
  const g = new Group();
  g.add(box(x - 0.06, x + 0.06, 0, 2.2, z - 0.06, z + 0.06, M.frame));
  const p = [x + toward[0] * 0.1, pulleyY, z + toward[2] * 0.1];
  const wheel = cyl(0.04, 0.025, M.iron, 20);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(...p);
  g.add(wheel, box(x - 0.03, x + 0.03, pulleyY - 0.05, pulleyY + 0.05, z, p[2], M.frame));
  return g;
}
const pulleyAt = (x, z, y, toward = [0, 0, 1]) => [x + toward[0] * 0.1, y, z + toward[2] * 0.1];
function pullupBar(y, z) {
  const g = new Group();
  const bar = cyl(0.016, 1.5, M.steel, 12);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, y, z);
  g.add(bar);
  for (const x of [-0.72, 0.72]) g.add(box(x - 0.04, x + 0.04, 0, y + 0.06, z - 0.04, z + 0.04, M.frame), box(x - 0.04, x + 0.04, 0, 0.04, z - 0.45, z + 0.45, M.frame));
  return g;
}
const floorPad = (z0, z1, w = 0.72) => mesh(new BoxGeometry(w, 0.012, z1 - z0), M.mat, [0, 0.006, (z0 + z1) / 2]);

// ---------- Gym exercises ----------
// Standing tall; bench lying; the common arm holds. Positions are world points in metres.
const STAND = { root: [0, STAND_Y, 0] };
const BENCH = 0.45;
const onBench = (z = 0.2) => ({ root: [0, BENCH + 0.105, z], tilt: -90, neck: 4,
  L: { foot: [0.3, L.ankleUp, z + 0.46], hip: [0, 18] }, R: { foot: [-0.3, L.ankleUp, z + 0.46], hip: [0, 18] } });
const hang = both({ sh: [2, 8], elbow: 8, curl: 88 });
const gripHold = { L: { curl: 88 }, R: { curl: 88 } };
const reach2 = (to, pole, extra = {}) => ({
  L: { reach: to, pole, curl: 88, ...extra },
  R: { reach: [-to[0], to[1], to[2]], pole: [-pole[0], pole[1], pole[2]], curl: 88, ...extra },
});
const feetAt = (x, z, extra = {}) => ({ L: { foot: [x, L.ankleUp, z], ...extra }, R: { foot: [-x, L.ankleUp, z], ...extra } });
const gymSide = (target, size, y = 0.22) => ({ dir: [1, y, 0.42], target, size });

const GYM = {
  19: { // Barbell bench press
    camera: { dir: [0.8, 0.75, 1], target: [0, 0.7, 0.0], size: [2.22, 2.22] },
    props: () => bench(-0.85, 0.5),
    gear: [barInHands()],
    glow: ["chest", [0.08, 0.2, 0.1]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(onBench(), reach2([0.39, 1.075, -0.155], [1, -1, 1], { fixedGrip: true })),
      merge(onBench(), reach2([0.39, 0.64, 0.03], [1, -1, 1], { fixedGrip: true })),
    ],
  },
  20: { // Incline dumbbell press
    camera: { dir: [1, 0.35, 0.55], target: [0, 0.95, 0.0], size: [1.6, 1.65] },
    props: () => inclineBench(52),
    gear: [dumbbells()],
    glow: ["chest", [0.08, 0.22, 0.1]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      ...[-12, 83].map(pressAngle => merge(
        { root: [0, 0.56, 0.04], tilt: -52, neck: 10 },
        feetAt(0.2, 0.5, { hip: [0, 10] }), both({ pressAngle, curl: 88 }),
      )),
    ],
  },
  21: { // Push-up
    camera: { dir: [1, 0.32, 0.32], target: [0, 0.32, 0.08], size: [2.15, 1.0] },
    props: () => floorPad(-0.85, 1.1, 0.9),
    glow: ["chest", [0.08, 0.2, 0.1]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.479, 0.19], tilt: 73, neck: -8 }, reach2([0.3, 0.035, 0.56], [0.4, 0.4, -1], { curl: 10, palmDown: true, ankle: 17 })),
      merge({ root: [0, 0.337, 0.22], tilt: 82, neck: -8 }, reach2([0.3, 0.035, 0.56], [0.6, 0.5, -1], { curl: 10, palmDown: true, ankle: 8 })),
    ],
  },
  22: { // Dumbbell fly
    camera: { dir: [1, 0.62, 0.42], target: [0, 0.72, 0.02], size: [2.1, 1.3] },
    props: () => bench(-0.85, 0.5),
    gear: [dumbbells()],
    glow: ["chest", [0.08, 0.2, 0.1]], glowT: true,
    key: ["shoulderL", [0, 0, 0]],
    poses: [-10, 84].map(flyAngle => merge(onBench(), both({ flyAngle, flyAxis: [1, 0.12], curl: 88 }))),
  },
  23: { // Standing cable fly
    view: "front",
    camera: { dir: [0.55, 0.28, 1], target: [0, 1.12, 0.05], size: [2.3, 2.15] },
    props: () => group(column(0.98, -0.12, 1.75, [-1, 0, 0]), column(-0.98, -0.12, 1.75, [1, 0, 0])),
    gear: [cables(pulleyAt(0.98, -0.12, 1.75, [-1, 0, 0]), ["L"]), cables(pulleyAt(-0.98, -0.12, 1.75, [1, 0, 0]), ["R"])],
    glow: ["chest", [0.08, 0.2, 0.1]], glowT: true,
    key: ["shoulderL", [0, 0, 0]],
    poses: [80, -12].map(flyAngle => merge(
      { root: [0, STAND_Y - 0.01, 0], tilt: 10 }, feetAt(0.12, 0),
      both({ flyAngle, flyAxis: [-0.32, 1], curl: 88 }),
    )),
  },
  24: { // Lat pulldown
    camera: { dir: [1, 0.25, 0.55], target: [0, 1.2, 0.12], size: [1.45, 2.45] },
    props: () => group(bench(-0.2, 0.2, 0.46), box(-0.25, 0.25, 0.68, 0.76, 0.28, 0.38, M.pad), box(-0.05, 0.05, 0, 2.25, 0.58, 0.68, M.frame),
      box(-0.04, 0.04, 2.17, 2.25, 0.08, 0.68, M.frame)),
    gear: [barInHands({ length: 1.15, plate: 0 }), cables([0, 2.17, 0.12])],
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.6, -0.02], tilt: -10 }, seatedFeet(0.4), reach2([0.34, 1.46, 0.06], [1, 0, -0.2], { fixedGrip: true })),
      merge({ root: [0, 0.6, -0.02], tilt: -14 }, seatedFeet(0.4), reach2([0.34, 0.90, 0.035], [0.6, -1, -0.5], { fixedGrip: true, girdle: [-1, 2] })),
    ],
  },
  25: { // Pull-up
    view: "front",
    camera: { dir: [0.62, 0.12, 1], target: [0, 1.55, 0.02], size: [1.6, 2.7] },
    props: () => pullupBar(2.2, 0.06),
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 1.24, 0], tilt: -4 }, reach2([0.34, 2.115, 0.03], [1, -1, -0.2], { fixedGrip: true }), both({ hip: [8], knee: 40 })),
      merge({ root: [0, 1.68, -0.02], tilt: -8, neck: -8 }, reach2([0.34, 2.115, 0.03], [1, -1, -0.3], { fixedGrip: true, girdle: [-1, 2] }), both({ hip: [8], knee: 40 })),
    ],
  },
  26: { // Seated cable row
    camera: { dir: [1, 0.3, 0.45], target: [0, 0.68, 0.32], size: [2.0, 1.5] },
    props: () => group(bench(-0.55, 0.25, 0.42), box(-0.22, 0.22, 0.12, 0.5, 0.78, 0.82, M.frame), column(0, 1.05, 0.42, [0, 0, -1])),
    gear: [barInHands({ length: 0.23, plate: 0 }), cables(pulleyAt(0, 1.05, 0.42, [0, 0, -1]))],
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.53, -0.12], tilt: 14 }, both({ footPitch: -90 }), { L: { foot: [0.13, 0.25, 0.695] }, R: { foot: [-0.13, 0.25, 0.695] } }, reach2([0.07, 0.84, 0.50], [0.3, -1, 0], { girdle: [0.5, -2], turn: -10 })),
      merge({ root: [0, 0.53, -0.12], tilt: -4 }, both({ footPitch: -90 }), { L: { foot: [0.13, 0.25, 0.695] }, R: { foot: [-0.13, 0.25, 0.695] } }, reach2([0.1, 0.8, 0.17], [0.3, -0.3, -1], { girdle: [-1, 3], turn: -10 })),
    ],
  },
  27: { // One-arm dumbbell row
    camera: { dir: [1, 0.4, 0.3], target: [0, 0.72, 0.12], size: [1.9, 1.5] },
    props: () => bench(-0.5, 0.7, 0.45, -0.12),
    gear: [dumbbells("L")],
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.922, -0.02], tilt: 76, neck: -15 }, { R: { hip: [76], knee: 88, ankle: 30, reach: [-0.17, 0.48, 0.48], pole: [-0.3, 0, -1], curl: 15, palmDown: true },
        L: { foot: [0.24, L.ankleUp, 0.12], hip: [0, 6], reach: [0.22, 0.5, 0.36], pole: [0, 1, -0.6], curl: 88 } }),
      merge({ root: [0, 0.922, -0.02], tilt: 76, neck: -15 }, { R: { hip: [76], knee: 88, ankle: 30, reach: [-0.17, 0.48, 0.48], pole: [-0.3, 0, -1], curl: 15, palmDown: true },
        L: { foot: [0.24, L.ankleUp, 0.12], hip: [0, 6], reach: [0.2, 0.88, 0.16], pole: [0, 1, -0.6], curl: 88, girdle: [0, 3] } }),
    ],
  },
  28: { // Deadlift
    camera: { dir: [1, 0.25, 0.85], target: [0, 0.85, 0.05], size: [2.05, 2.05] },
    gear: [barInHands()],
    key: ["hipL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.616, -0.265], tilt: 51, neck: -28 }, feetAt(0.15, 0.0, { hip: [0, 5] }), reach2([0.24, 0.305, 0.17], [0, 0, -1])),
      merge({ root: [0, 0.87, -0.20], tilt: 38, neck: -23 }, feetAt(0.15, 0.0, { hip: [0, 5] }), reach2([0.24, 0.59, 0.17], [0, 0, -1])),
      merge({ root: [0, STAND_Y - 0.01, 0] }, feetAt(0.15, 0.0, { hip: [0, 5] }), reach2([0.24, 0.79, 0.12], [0, 0, -1])),
    ],
  },
  29: { // Seated dumbbell shoulder press
    view: "front",
    camera: { dir: [0.6, 0.22, 1], target: [0, 1.05, 0.02], size: [1.45, 2.0] },
    props: () => uprightBench(6),
    gear: [dumbbells()],
    glow: ["shoulderL", [0.02, 0, 0.02]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [-13, 84].map(pressAngle => merge(
      { root: [0, 0.59, -0.02], tilt: -5 }, seatedFeet(0.42), both({ pressAngle, curl: 88 }),
    )),
  },
  30: { // Lateral raise
    view: "front",
    camera: { dir: [0.3, 0.12, 1], target: [0, 1.1, 0], size: [2.0, 2.05] },
    gear: [dumbbells()],
    glow: ["shoulderL", [0.03, 0.01, 0]], glowT: true,
    key: ["shoulderL", [0, 0, 0]],
    poses: [
      merge(STAND, both({ sh: [10, 8, 0], elbow: 14, curl: 88 })),
      merge(STAND, both({ sh: [10, 84, 0], elbow: 16, curl: 88 })),
    ],
  },
  31: { // Bent-over rear delt fly
    camera: { dir: [0.75, 0.5, 0.9], target: [0, 0.9, 0.06], size: [1.9, 1.85] },
    gear: [dumbbells()],
    key: ["shoulderL", [0, 0, 0]],
    poses: [0, 82].map(flyAngle => merge(
      { root: [0, 0.9, -0.14], tilt: 55, neck: -20 }, feetAt(0.13, 0.02),
      both({ flyAngle, flyAxis: [-1, 0.12], curl: 88 }),
    )),
  },
  32: { // Face pull
    camera: { dir: [1, 0.35, 0.4], target: [0, 1.3, 0.38], size: [1.7, 1.9] },
    props: () => column(0, 1.0, 1.62, [0, 0, -1]),
    gear: [cables(pulleyAt(0, 1.0, 1.62, [0, 0, -1]), ["L", "R"])],
    key: ["shoulderL", [0, 0, 0]],
    poses: [
      merge({ root: [0, STAND_Y - 0.01, 0], tilt: -4 }, reach2([0.09, 1.45, 0.485], [1, -0.4, 0], { turn: -60 })),
      merge({ root: [0, STAND_Y - 0.01, 0], tilt: -4 }, reach2([0.21, 1.55, 0.12], [1, 0.3, -0.5], { turn: -60, girdle: [0, 3] })),
    ],
  },
  33: { // Barbell curl
    camera: { dir: [0.85, 0.15, 1], target: [0, 1.05, 0.08], size: [1.55, 2.0] },
    gear: [barInHands({ length: 1.3, plate: 0.13 })],
    glow: ["shoulderL", [0, -0.17, 0.05]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(STAND, both({ sh: [3, 7], elbow: 8, turn: 90, curl: 88 })),
      merge(STAND, both({ sh: [12, 7], elbow: 138, turn: 90, curl: 88 })),
    ],
  },
  34: { // Dumbbell curl
    camera: gymSide([0, 1.05, 0.08], [1.1, 2.0], 0.15),
    gear: [dumbbells()],
    glow: ["shoulderL", [0, -0.17, 0.05]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(STAND, both({ sh: [3, 7], elbow: 8, turn: 90, curl: 88 })),
      merge(STAND, both({ sh: [10, 7], elbow: 138, turn: 90, curl: 88 })),
    ],
  },
  35: { // Hammer curl
    camera: gymSide([0, 1.05, 0.08], [1.1, 2.0], 0.15),
    gear: [dumbbells()],
    glow: ["shoulderL", [0, -0.17, 0.05]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(STAND, both({ sh: [3, 7], elbow: 8, turn: 0, curl: 88 })),
      merge(STAND, both({ sh: [10, 7], elbow: 135, turn: 0, curl: 88 })),
    ],
  },
  36: { // Concentration curl
    view: "front",
    camera: { dir: [0.75, 0.3, 1], target: [0.02, 0.72, 0.12], size: [1.5, 1.75] },
    props: () => bench(-0.35, 0.25, 0.45),
    gear: [dumbbells("L")],
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.57, -0.04], tilt: 34, neck: 10 }, feetAt(0.32, 0.42, { hip: [0, 22] }),
        { L: { sh: [36, -12, 0], elbow: 10, turn: 90, curl: 88 }, R: { reach: [-0.2, 0.56, 0.25], pole: [-0.3, 0, -1], curl: 18, palmDown: true } }),
      merge({ root: [0, 0.57, -0.04], tilt: 34, neck: 10 }, feetAt(0.32, 0.42, { hip: [0, 22] }),
        { L: { sh: [36, -12, 0], elbow: 128, turn: 90, curl: 88 }, R: { reach: [-0.2, 0.56, 0.25], pole: [-0.3, 0, -1], curl: 18, palmDown: true } }),
    ],
  },
  37: { // Cable triceps pushdown
    camera: gymSide([0, 1.25, 0.18], [1.4, 2.25], 0.18),
    props: () => column(0, 0.55, 1.95, [0, 0, -1]),
    gear: [barInHands({ length: 0.5, plate: 0 }), cables(pulleyAt(0, 0.55, 1.95, [0, 0, -1]))],
    glow: ["shoulderL", [0, -0.17, -0.05]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, STAND_Y - 0.01, 0], tilt: 8 }, feetAt(0.13, 0), both({ sh: [10, 4], elbow: 100, turn: -88, curl: 88 })),
      merge({ root: [0, STAND_Y - 0.01, 0], tilt: 8 }, feetAt(0.13, 0), both({ sh: [10, 4], elbow: 6, turn: -88, curl: 88 })),
    ],
  },
  38: { // Overhead dumbbell triceps extension
    camera: gymSide([0, 1.3, 0], [1.0, 2.3], 0.18),
    gear: [dumbbellBothHands()],
    glow: ["shoulderL", [0, -0.17, -0.05]], glowT: true,
    key: ["elbowL", [0, 0, 0]],
    poses: [8, 105].map(elbow => merge(STAND, both({ elbow, curl: 70, sharedWeight: true }))),
  },
  39: { // Lying triceps extension
    camera: { dir: [0.8, 0.75, 1], target: [0, 0.72, -0.05], size: [1.95, 1.45] },
    props: () => bench(-0.85, 0.5),
    gear: [barInHands({ length: 1.25, plate: 0.13, ez: true })],
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge(onBench(), both({ sh: [98, 5], elbow: 6, turn: -90, curl: 88 })),
      merge(onBench(), both({ sh: [98, 5], elbow: 103, turn: -90, curl: 88 })),
    ],
  },
  40: { // Bench dip
    camera: gymSide([0, 0.65, 0.2], [1.7, 1.55], 0.25),
    props: () => bench(-0.5, 0.5, 0.45, -0.27, true),
    key: ["elbowL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.629, 0.02], tilt: 4 }, feetAt(0.11, 0.695, { footPitch: -35 }), reach2([0.19, 0.48, -0.19], [0, 0, -1], { curl: 40, palmDown: true })),
      merge({ root: [0, 0.4, -0.03], tilt: 8 }, feetAt(0.11, 0.695, { footPitch: -35 }), reach2([0.19, 0.48, -0.19], [0, 0, -1], { curl: 40, palmDown: true })),
    ],
  },
  41: { // Barbell back squat
    camera: { dir: [1, 0.25, 0.8], target: [0, 0.95, -0.05], size: [2.1, 2.15] },
    gear: [barOn("chest", [0, 0.275, -0.09])],
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge({ root: [0, STAND_Y - 0.006, 0] }, feetAt(0.17, 0.02, { hip: [0, 10, 12] }), reach2([0.4, 0.275, -0.09], [0.2, -1, -0.6], { frame: "chest", barGrip: 180 })),
      merge({ root: [0, 0.6, -0.2], tilt: 38, neck: -25 }, feetAt(0.17, 0.02, { hip: [0, 12, 14] }), reach2([0.4, 0.275, -0.09], [0.2, -1, -0.6], { frame: "chest", barGrip: 180 })),
    ],
  },
  42: { // Goblet squat
    view: "front",
    camera: { dir: [0.75, 0.25, 1], target: [0, 0.85, 0.05], size: [1.5, 2.0] },
    gear: [dumbbellOn("chest", [0, 0.13, 0.19])],
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge({ root: [0, STAND_Y - 0.007, 0] }, feetAt(0.18, 0.02, { hip: [0, 12, 14] }), reach2([0.117, 0.15, 0.19], [0.3, -1, 0.1], { frame: "chest", curl: 60, turn: 20 })),
      merge({ root: [0, 0.5, -0.12], tilt: 22, neck: -12 }, feetAt(0.18, 0.02, { hip: [0, 22, 22] }), reach2([0.117, 0.15, 0.19], [0.3, -1, 0.1], { frame: "chest", curl: 60, turn: 20 })),
    ],
  },
  43: { // Leg press
    camera: { dir: [1, 0.3, 0.3], target: [0, 0.75, 0.3], size: [2.2, 1.7] },
    props: () => group(box(-0.2, 0.2, 0.26, 0.34, -0.32, 0.12, M.pad), backPad([0, 0.34, -0.3], 62, 0.8, 0.4),
      box(-0.05, 0.05, 0, 0.28, -0.3, 0.1, M.frame), rod([0.25, 0.32, 0.29], [0.25, 1.21, 1.18], 0.02, M.steel), rod([-0.25, 0.32, 0.29], [-0.25, 1.21, 1.18], 0.02, M.steel),
      box(-0.3, 0.3, 0, 0.05, 0.2, 1.25, M.frame), rod([0, 0.05, 1.15], [0, 1.2, 1.15], 0.03, M.frame)),
    gear: [footplate([0, 1, 1])],
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge({ root: [0, 0.46, -0.06], tilt: -62, neck: 20 }, feetAt(0.13, 0, { footPitch: -135 }), { L: { foot: [0.13, 0.78, 0.33] }, R: { foot: [-0.13, 0.78, 0.33] } },
        both({ reach: [0.3, 0.42, -0.05], pole: [0, 0, -1], curl: 80 }), { R: { reach: [-0.3, 0.42, -0.05] } }),
      merge({ root: [0, 0.46, -0.06], tilt: -62, neck: 20 }, feetAt(0.13, 0, { footPitch: -135 }), { L: { foot: [0.13, 0.977, 0.527] }, R: { foot: [-0.13, 0.977, 0.527] } },
        both({ reach: [0.3, 0.42, -0.05], pole: [0, 0, -1], curl: 80 }), { R: { reach: [-0.3, 0.42, -0.05] } }),
    ],
  },
  44: { // Romanian deadlift
    camera: { dir: [1, 0.25, 0.85], target: [0, 0.85, 0.05], size: [2.05, 2.05] },
    gear: [barInHands()],
    key: ["hipL", [0, 0, 0]],
    poses: [
      merge({ root: [0, STAND_Y - 0.01, 0] }, feetAt(0.12, 0.02), reach2([0.23, 0.8, 0.12], [0, 0, -1])),
      merge({ root: [0, 0.93, -0.18], tilt: 60, neck: -25 }, feetAt(0.12, 0.02), reach2([0.23, 0.55, 0.15], [0, 0, -1])),
    ],
  },
  45: { // Dumbbell split squat
    camera: gymSide([0, 0.85, 0], [1.75, 2.0]),
    gear: [dumbbells()],
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge({ root: [0, 0.895, -0.02] }, hang, { L: { foot: [0.11, L.ankleUp, 0.36] }, R: { foot: [-0.11, L.ankleUp, -0.44], heel: 55 } }),
      merge({ root: [0, 0.56, -0.04] }, hang, { L: { foot: [0.11, L.ankleUp, 0.36] }, R: { foot: [-0.11, L.ankleUp, -0.44], heel: 62 } }),
    ],
  },
  46: { // Leg extension machine
    camera: gymSide([0, 0.7, 0.2], [1.5, 1.6], 0.25),
    props: () => group(bench(-0.25, 0.25, 0.5), backPad([0, 0.5, -0.24], 10, 0.75, 0.42), box(-0.03, 0.03, 0, 0.5, -0.27, -0.2, M.frame)),
    gear: [roller("kneeL", [-0.09, -0.36, 0.075], 0.4, [0.13, 0, 0])],
    key: ["kneeL", [0, 0, 0.05]],
    poses: [
      merge({ root: [0, 0.645, -0.04], tilt: -8 }, both({ hip: [92], knee: 86, ankle: -6 }), reach2([0.3, 0.6, -0.02], [0, 0, -1], { curl: 80 })),
      merge({ root: [0, 0.645, -0.04], tilt: -8 }, both({ hip: [92], knee: 8, ankle: -12 }), reach2([0.3, 0.6, -0.02], [0, 0, -1], { curl: 80 })),
    ],
  },
  47: { // Lying leg curl machine
    camera: { dir: [1, 0.42, 0.25], target: [0, 0.58, 0.15], size: [2.1, 1.3] },
    props: () => bench(-0.32, 1.05, 0.5),
    gear: [roller("kneeL", [-0.09, -0.37, -0.075], 0.4, [0.13, 0, 0])],
    key: ["kneeL", [0, 0, -0.04]],
    poses: [
      merge({ root: [0, 0.61, 0.13], tilt: 90, neck: -25 }, both({ knee: 6, ankle: 10 }), reach2([0.22, 0.4, 0.92], [1, 0.3, 0], { curl: 80 })),
      merge({ root: [0, 0.61, 0.13], tilt: 90, neck: -25 }, both({ knee: 112, ankle: -5 }), reach2([0.22, 0.4, 0.92], [1, 0.3, 0], { curl: 80 })),
    ],
  },
  48: { // Standing calf raise
    camera: gymSide([0, 0.92, 0.03], [1.05, 2.0], 0.12),
    gear: [dumbbells()],
    key: ["ankleL", [0, 0, 0]],
    poses: [
      merge({ root: [0, STAND_Y - 0.01, 0] }, hang, feetAt(0.1, 0.0, { heel: 0 })),
      merge({ root: [0, STAND_Y + 0.085, 0] }, hang, feetAt(0.1, 0.0, { heel: 36 })),
    ],
  },
  49: { // Barbell hip thrust
    camera: { dir: [0.85, 0.5, 1], target: [0, 0.42, -0.05], size: [2.05, 1.45] },
    props: () => bench(-0.5, 0.5, 0.42, -0.53, true),
    gear: [barOn("root", [0, -0.07, 0.14])],
    glow: ["root", [0.08, -0.1, -0.08]], glowT: true,
    key: ["hipL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 0.25, -0.1], tilt: -38, neck: 20 }, feetAt(0.17, 0.42, { hip: [0, 10] }), reach2([0.32, -0.07, 0.14], [1, -1, 0], { frame: "root", barGrip: 0 })),
      merge({ root: [0, 0.55, 0], tilt: -90, neck: 35 }, feetAt(0.17, 0.42, { hip: [0, 10] }), reach2([0.32, -0.07, 0.14], [1, -1, 0], { frame: "root", barGrip: 0 })),
    ],
  },
  50: { // Forearm plank
    camera: { dir: [1, 0.35, 0.18], target: [0, 0.28, 0.05], size: [1.95, 0.95] },
    props: () => floorPad(-0.85, 1.1, 0.9),
    key: ["root", [0.1, 0, 0.08]],
    poses: [
      merge({ root: [0, 0.16, 0.29], tilt: 58, neck: -15 }, both({ hip: [-38], ankle: -6, sh: [58, 0], elbow: 90, turn: -80, curl: 30 })),
      merge({ root: [0, 0.306, 0.285], tilt: 84, neck: -5 }, both({ sh: [84, 0], ankle: 6, elbow: 90, turn: -80, curl: 30 })),
    ],
  },
  51: { // Crunch
    camera: { dir: [1, 0.6, 0.25], target: [0, 0.2, -0.1], size: [1.75, 0.95] },
    props: () => floorPad(-0.95, 0.9),
    key: ["chest", [0.12, 0.05, 0.08]],
    poses: [
      merge(SUPINE, supineFeet(), { neck: 0 }, reach2([-0.09, 0.2, 0.13], [1, 0, 0.3], { frame: "chest", curl: 20 })),
      merge(SUPINE, supineFeet(), { neck: 18, spine: [30] }, reach2([-0.09, 0.2, 0.13], [1, 0, 0.3], { frame: "chest", curl: 20 })),
    ],
  },
  52: { // Hanging knee raise
    view: "front",
    camera: { dir: [1, 0.15, 0.6], target: [0, 1.45, 0.1], size: [1.6, 2.6] },
    props: () => pullupBar(2.2, 0.06),
    key: ["hipL", [0, 0, 0]],
    poses: [
      merge({ root: [0, 1.233, 0], tilt: -3 }, reach2([0.3, 2.115, 0.03], [1, -1, -0.2], { fixedGrip: true }), both({ hip: [6], knee: 12 })),
      merge({ root: [0, 1.258, -0.015], tilt: -14 }, reach2([0.3, 2.115, 0.03], [1, -1, -0.2], { fixedGrip: true }), both({ hip: [100], knee: 95 })),
    ],
  },
  53: { // Side plank
    view: "front",
    camera: { dir: [-1, 0.45, 0.4], target: [0, 0.3, 0.0], size: [1.9, 1.0] },
    props: () => floorPad(-0.95, 0.95, 0.9),
    key: ["root", [0, 0, 0.1]],
    poses: [
      merge({ root: [0, 0.277, 0.1], side: true, lift: 40 }, { R: { hip: [0, -33] }, L: { hip: [0, 33] } }),
      merge({ root: [0, 0.44, 0.1], side: true, lift: 18 }, both({ hip: [0, 0] })),
    ].map(pose => merge(pose, {
      R: { reach: [-0.26, 0.055, -0.3], pole: [0, -1, 0], curl: 20, turn: -80 },
      L: { sh: [0, 8], elbow: 15 },
    })),
  },
};
Object.assign(EX, GYM);

for (const ex of Object.values(EX)) ex.poses = ex.poses.map(withDefaults);

// ---------- Rendering ----------
let stage = null;
function createStage() {
  const canvas = document.createElement("canvas");
  canvas.className = "figure3d";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene();
  scene.add(new HemisphereLight("#ffffff", "#c9d3be", 1.35));
  const sun = new DirectionalLight("#fff4e6", 2.3);
  sun.position.set(-1.6, 3.6, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 9 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new DirectionalLight("#dfeaff", 0.55);
  fill.position.set(2, 1.5, -2);
  scene.add(fill);
  const floor = new Mesh(new CircleGeometry(3, 48), new ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const person = buildPerson();
  scene.add(person.root);
  const camera = new PerspectiveCamera(28, 1, 0.05, 30);
  const glow = new Sprite(new SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, depthTest: false }));
  glow.renderOrder = 8;
  glow.scale.set(0.24, 0.24, 1);
  const key = new Sprite(new SpriteMaterial({ map: jointTexture(), depthTest: false, transparent: true }));
  key.scale.set(0.05, 0.05, 1);
  key.renderOrder = 10;
  const arrows = [arrowMesh(), arrowMesh()];
  scene.add(glow, key, ...arrows);
  return { canvas, renderer, scene, camera, person, glow, key, arrows, props: null, propsId: null, size: [0, 0], gear: { scene: [], attach: [], updates: [] } };
}

const pointOn = (name, offset) => stage.person[name].localToWorld(new Vector3(...offset));

const viewpoints = { side: [1, 0, 0], front: [0, 0, 1], overhead: [0, 1, 0.001], left: [-1, 0, 0], back: [0, 0, -1] };

// Use world coordinates, so rotating the camera never changes the measured angle.
function modelAngle(ex) {
  const joint = ex.key?.[0];
  const landmarks = {
    elbowL: ["Elbow", "shoulderL", "wristL"],
    kneeL: ["Knee", "hipL", "ankleL"],
    hipL: ["Trunk–thigh", "shoulderL", "kneeL"],
    shoulderL: ["Arm–torso", "elbowL", "hipL"],
  }[joint];
  if (!landmarks) return "";
  const [label, first, last] = landmarks;
  const point = name => stage.person[name].getWorldPosition(new Vector3());
  const center = point(joint);
  const radians = point(first).sub(center).angleTo(point(last).sub(center));
  return `${label} · ${Math.round(radians * 180 / Math.PI)}°`;
}

function frameCamera(ex, width, height, view) {
  const { dir, target, size } = ex.camera;
  const aspect = width / height;
  const half = Math.tan(rad(stage.camera.fov / 2));
  const distance = Math.max(size[1] / 2 / half, size[0] / 2 / (half * aspect)) * 1.04;
  const d = new Vector3(...(viewpoints[view] || dir)).normalize();
  stage.camera.aspect = aspect;
  stage.camera.position.set(target[0] + d.x * distance, target[1] + d.y * distance, target[2] + d.z * distance);
  stage.camera.lookAt(...target);
  stage.camera.updateProjectionMatrix();
  // Fit the entire motion once per view to avoid zooming as the limbs move.
  if (viewpoints[view] || !ex.closeUp) {
    const camera = stage.camera;
    camera.updateMatrixWorld();
    let extra = 0;
    for (const phase of [0, .25, .5, .75, 1]) {
      applyPose(stage.person, keyframes(ex.poses, phase));
      for (const update of stage.gear.updates) update();
      for (const root of [stage.person.root, ...stage.gear.scene]) {
        root.updateWorldMatrix(true, true);
        root.traverseVisible(part => {
          if (!part.isMesh) return;
          const geometry = part.geometry;
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          const bounds = geometry.boundingBox.clone().applyMatrix4(
            new Matrix4().multiplyMatrices(camera.matrixWorldInverse, part.matrixWorld));
          const x = Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x));
          const y = Math.max(Math.abs(bounds.min.y), Math.abs(bounds.max.y));
          extra = Math.max(extra, bounds.max.z + Math.max(x / aspect, y) * 1.06 / half);
        });
      }
    }
    camera.position.addScaledVector(d, extra);
  }
}

function draw(container, id, t, effort = 0, view = "auto") {
  const ex = EX[id];
  if (!ex || !container) return false;
  try {
    stage ??= createStage();
  } catch {
    window.Figure3D.has = () => false;
    return false;
  }
  if (stage.renderer.getContext().isContextLost()) return false;
  if (stage.canvas.parentNode !== container) {
    container.replaceChildren(stage.canvas);
    container.classList?.add("is-3d");
  }
  if (stage.propsId !== id) {
    if (stage.props) stage.scene.remove(stage.props);
    for (const o of stage.gear.scene) stage.scene.remove(o);
    for (const [parent, o] of stage.gear.attach) parent.remove(o);
    stage.gear = { scene: [], attach: [], updates: [] };
    for (const part of ex.gear ?? []) part(stage.person, stage.gear);
    for (const o of stage.gear.scene) stage.scene.add(o);
    for (const [parent, o] of stage.gear.attach) parent.add(o);
    for (const o of [...stage.gear.scene, ...stage.gear.attach.map(([, o]) => o)])
      o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    stage.props = ex.props?.() ?? new Group();
    stage.props.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    stage.scene.add(stage.props);
    stage.propsId = id;
    stage.size = [0, 0];
  }
  const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight);
  if (width !== stage.size[0] || height !== stage.size[1] || stage.view !== view) {
    stage.renderer.setSize(width, height, false);
    frameCamera(ex, width, height, view);
    stage.view = view;
    stage.size = [width, height];
  }
  applyPose(stage.person, keyframes(ex.poses, t));
  for (const update of stage.gear.updates) update();
  stage.glow.visible = Boolean(ex.glow);
  if (ex.glow) {
    stage.glow.position.copy(pointOn(...ex.glow));
    // Gym demos: the working muscle glows as the weight moves.
    stage.glow.material.opacity = 0.12 + 0.4 * (ex.glowT ? t : effort);
  }
  stage.key.visible = Boolean(ex.key);
  if (ex.key) stage.key.position.copy(pointOn(...ex.key));
  stage.arrows.forEach((arrow, i) => {
    const spec = ex.arrows?.[i];
    if (!spec) return void (arrow.visible = false);
    placeArrow(arrow, pointOn(spec[0], spec[1]), spec[2], 0.07 + 0.11 * effort, 0.35 + 0.65 * effort);
  });
  stage.renderer.render(stage.scene, stage.camera);
  window.Figure3D.angle = modelAngle(ex);
  return true;
}

function supported() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export { EX, buildPerson, applyPose, keyframes, gripOf };
if (typeof window !== "undefined") {
  const ok = supported();
  window.Figure3D = { has: (id) => ok && id in EX, draw, view: (id) => EX[id]?.view ?? "side" };
  window.dispatchEvent(new Event("figure3d-ready"));
}
