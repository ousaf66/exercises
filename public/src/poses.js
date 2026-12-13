// Illustrated, jointed figures for every exercise. Each rig maps t (0 = start, 1 = end)
// to a drawing; the demo timeline animates t through set up, move, hold and return.
const C = {
  ink: "#193f35", hair: "#1d3a31", shirt: "#b97553", shirtFar: "#8a654c", shorts: "#265749", shortsFar: "#1b483d",
  skin: "#bb7956", skinFar: "#8e694f", skinLight: "#d9a17d", shoe: "#edf2d8", shoeFar: "#c9d4b8",
  furniture: "#a5b5a0", furnitureDark: "#7f9a89", wall: "#e3e9da", wallEdge: "#b8c9b5", towel: "#f3efdc",
  mat: "#c9dfae", lime: "#d2eb8f", blade: "#a0603f",
};
const GHOST = Object.fromEntries(Object.keys(C).map((key) => [key, "#7f9c8b"]));
const ARROW = "#c4561d", TRAIL = "#3f7a5e", GLOW = "#f0a03c";
const FLOOR = 214;
const LEN = { trunk: 58, thigh: 48, shin: 46, foot: 16, upper: 31, fore: 28 };

const fx = (n) => (+n).toFixed(1);
const pt = ([x, y]) => `${fx(x)},${fx(y)}`;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (f) => f * f * (3 - 2 * f);
const mid = (a, b, t = 0.5) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const line = (items, color, width, extra = "") =>
  `<polyline points="${items.map(pt).join(" ")}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const dot = ([x, y], r, fill, extra = "") => `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}" fill="${fill}"${extra}/>`;
const oval = ([x, y], rx, ry, fill, extra = "") =>
  `<ellipse cx="${fx(x)}" cy="${fx(y)}" rx="${fx(rx)}" ry="${fx(ry)}" fill="${fill}"${extra}/>`;
const box = (x, y, w, h, fill, r = 3, extra = "") =>
  `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(w)}" height="${fx(h)}" rx="${r}" fill="${fill}"${extra}/>`;
const label = ([x, y], text, size = 9, fill = C.ink, anchor = "middle") =>
  `<text x="${fx(x)}" y="${fx(y)}" font-size="${size}" font-weight="700" fill="${fill}" text-anchor="${anchor}" font-family="-apple-system, system-ui, sans-serif">${text}</text>`;

function project([x, y], length, degrees) {
  const radians = degrees * Math.PI / 180;
  return [x + length * Math.cos(radians), y + length * Math.sin(radians)];
}
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;

// Two-bone solver: bend 1 bends a knee forward/upward, -1 the other way.
function ik(a, b, l1, l2, bend = 1) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy) || 0.01, l1 + l2 - 0.01);
  const ux = dx / (Math.hypot(dx, dy) || 1), uy = dy / (Math.hypot(dx, dy) || 1);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  return [a[0] + ux * along + uy * h, a[1] + uy * along - ux * h];
}

function mix(a, b, t) {
  if (typeof a === "number") return lerp(a, b ?? a, t);
  if (Array.isArray(a)) return a.map((value, i) => mix(value, b?.[i], t));
  if (a && typeof a === "object") {
    return Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b?.[key], t)]));
  }
  return a;
}
function keyframes(keys, t) {
  if (keys.length === 1) return keys[0];
  const span = Math.min(keys.length - 1.0001, Math.max(0, t) * (keys.length - 1));
  const i = Math.floor(span);
  return mix(keys[i], keys[i + 1], span - i);
}

function arrowHead(tip, deg, size, color, extra = "") {
  return `<polygon points="${[tip, project(tip, size, deg + 150), project(tip, size, deg - 150)].map(pt).join(" ")}" fill="${color}"${extra}/>`;
}
function arrow(from, to, color = ARROW, width = 4, extra = "") {
  return line([from, to], color, width, extra) + arrowHead(project(to, 3, angle(from, to)), angle(from, to), 9, color, extra);
}
function arcArrow(center, r, from, to, color = ARROW) {
  const points = Array.from({ length: 13 }, (_, i) => project(center, r, lerp(from, to, i / 12)));
  const end = points.at(-1);
  return line(points, color, 3) + arrowHead(end, angle(points.at(-2), end), 7, color);
}

// ---------- Side-view figure ----------
function sideLeg(hip, L) {
  const foot = L.foot ?? 0;
  let ankle = L.toe ? project(L.toe, LEN.foot, foot + 180) : L.ankle;
  let knee;
  if (ankle) knee = ik(hip, ankle, LEN.thigh, LEN.shin, L.bend ?? 1);
  else {
    knee = project(hip, LEN.thigh, L.thigh);
    ankle = project(knee, LEN.shin, L.shin);
  }
  return { hip, knee, ankle, toe: L.toe ?? project(ankle, LEN.foot, foot), heel: project(ankle, 4, foot + 180) };
}
function sideArm(shoulder, A) {
  if (A.hand) return { shoulder, elbow: ik(shoulder, A.hand, LEN.upper, LEN.fore, A.bend ?? -1), hand: A.hand };
  const elbow = project(shoulder, LEN.upper, A.upper);
  return { shoulder, elbow, hand: project(elbow, LEN.fore, A.fore) };
}
// ---------- Body drawing ----------
// Smooth closed outline through points (Catmull-Rom converted to cubic Bézier).
function smoothPath(pts) {
  const n = pts.length;
  const get = (i) => pts[(i + n) % n];
  let d = `M${pt(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    d += ` C${pt([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${pt([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${pt(p2)}`;
  }
  return d + "Z";
}
const SHADE = {
  "#bb7956": ["mwSkin", "#d69470", "#a3603c"], "#8e694f": ["mwSkinFar", "#a07759", "#77553f"],
  "#d9a17d": ["mwSkinLight", "#e8b796", "#c48764"], "#b97553": ["mwShirt", "#d4906b", "#9f5e3c"],
  "#8a654c": ["mwShirtFar", "#9c7457", "#73523d"], "#265749": ["mwShorts", "#32695a", "#1b4338"],
  "#1b483d": ["mwShortsFar", "#245446", "#14362d"], "#edf2d8": ["mwShoe", "#fafcef", "#d3dcc0"],
  "#c9d4b8": ["mwShoeFar", "#d6dfc6", "#aebb9b"],
};
const shadeDefs = `<defs>${Object.values(SHADE).map(([id, light, dark]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`).join("")}</defs>`;
const paint = (fill) => (SHADE[fill] ? `url(#${SHADE[fill][0]})` : fill);
const shape = (pts, fill, extra = "") => `<path d="${smoothPath(pts)}" fill="${paint(fill)}"${extra}/>`;

// A tapered, muscled limb from a to b. Each radius is a number or [one side, other side].
function limb(a, b, radii, fill, extra = "") {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const u = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], n = [-u[1], u[0]];
  const k = radii.length - 1;
  const side = (i, s) => {
    const r = Array.isArray(radii[i]) ? radii[i][s > 0 ? 0 : 1] : radii[i];
    const c = [a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k];
    return [c[0] + n[0] * r * s, c[1] + n[1] * r * s];
  };
  const end = (i) => (Array.isArray(radii[i]) ? (radii[i][0] + radii[i][1]) / 2 : radii[i]);
  const pts = [];
  for (let i = 0; i <= k; i++) pts.push(side(i, 1));
  pts.push([b[0] + u[0] * end(k) * 0.95, b[1] + u[1] * end(k) * 0.95]);
  for (let i = k; i >= 0; i--) pts.push(side(i, -1));
  pts.push([a[0] - u[0] * end(0) * 0.95, a[1] - u[1] * end(0) * 0.95]);
  const radius = Math.max(...radii.map((r) => (Array.isArray(r) ? Math.max(...r) : r)));
  if (!SHADE[fill] || radius < 2.5) return shape(pts, fill, extra);
  // Round shading across the limb, as light from the upper left falls on a cylinder.
  const lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] >= 0 ? 1 : -1;
  const m = mid(a, b);
  const from = [m[0] + n[0] * radius * lit, m[1] + n[1] * radius * lit];
  const to = [m[0] - n[0] * radius * lit, m[1] - n[1] * radius * lit];
  const [, light, dark] = SHADE[fill];
  const coords = `x1="${fx(from[0])}" y1="${fx(from[1])}" x2="${fx(to[0])}" y2="${fx(to[1])}"`;
  // Same geometry gives the same id, so repeated drawings stay identical and never clash.
  const id = "mwL" + hash(fill + coords);
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${coords}>` +
    `<stop offset="0" stop-color="${fill}"/><stop offset=".3" stop-color="${light}"/><stop offset=".62" stop-color="${fill}"/><stop offset="1" stop-color="${dark}"/></linearGradient>` +
    `<path d="${smoothPath(pts)}" fill="url(#${id})"${extra}/>`;
}
const LIGHT = [-0.55, -0.83];
function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
// Soft contact shadow where a foot meets the floor.
const footShadow = (x, c, rx = 12) => (c.ink === GHOST.ink ? "" : oval([x, FLOOR + 0.6], rx, 2.4, "#163a30", ' opacity=".2"'));
// Point in a local frame: origin, axis angle (along) and its normal (across).
const local = (origin, deg) => ([along, across]) => {
  const r = deg * Math.PI / 180;
  return [origin[0] + Math.cos(r) * along - Math.sin(r) * across, origin[1] + Math.sin(r) * along + Math.cos(r) * across];
};

const PROFILE = {
  thigh: [[9.5, 10], [10, 10.5], [8.8, 9.4], [7, 7.4], [6.4, 6.4]],
  shin: [[6, 6.2], [8, 5.6], [7, 5], [5, 4.2], [3.9, 3.9]],
  upper: [[6.4, 6.4], [6.2, 6.6], [5.4, 5.6], [4.7, 4.7]],
  fore: [[4.8, 4.8], [5.2, 4.8], [4.2, 4], [3.4, 3.4]],
};

function shoe(heel, toe, c, far) {
  return limb(heel, toe, [[4.6, 4.6], [5, 4.6], [4.2, 4], [3.4, 3.4]], far ? c.shoeFar : c.shoe, ` stroke="${c.ink}" stroke-width="1.3"`);
}
// A hand seen from the thumb side: palm, four separate fingers and a thumb. dir runs from wrist to fingertips.
// opts.open straightens the fingers; opts.thumb turns the thumb (degrees from the fingers); opts.palm lightens the palm.
function handShape(wrist, dir, c, far, opts = {}) {
  if (opts === true) opts = { open: true };
  const at = local(wrist, dir);
  const skin = far ? c.skinFar : c.skinLight;
  const crease = far ? "#6b4b37" : "#a5684d";
  const ghost = c.ink === GHOST.ink;
  const curl = opts.open ? 6 : 24;
  const stroke = ghost ? "" : ` stroke="${crease}" stroke-width=".5" stroke-opacity=".7"`;
  const finger = (across, length, i) => {
    const base = at([6.4, across]);
    const knuckle = project(base, length * 0.55, dir + curl * 0.5 + across * 1.2);
    const tip = project(knuckle, length * 0.45, dir + curl * 1.6 + across * 1.6);
    return limb(base, knuckle, [1.3, 1.25, 1.15], skin, stroke) + limb(knuckle, tip, [1.15, 1.05, 0.9], skin, stroke);
  };
  // Back fingers first so the front ones overlap them.
  let svg = [[2.7, 5.0], [0.9, 6.3], [-0.9, 6.8], [-2.6, 6.2]].map(([across, length], i) => finger(across, length, i)).join("");
  svg += shape([[-0.5, -3.1], [3, -3.6], [6.6, -3.5], [7.4, -1.6], [7.4, 1.8], [6.6, 3.5], [3, 3.5], [-0.5, 3]].map(at), opts.palm ? c.skinLight : skin, stroke);
  if (!ghost) svg += line([at([2.2, -1.2]), at([5.8, -0.2])], crease, 0.6, ' opacity=".45"');
  const thumbBase = at([1.6, -2.8]);
  const thumbDir = dir - (opts.thumb ?? 38);
  const thumbMid = project(thumbBase, 3.6, thumbDir);
  svg += limb(thumbBase, thumbMid, [1.75, 1.6, 1.45], skin, stroke) + limb(thumbMid, project(thumbMid, 3, thumbDir + 12), [1.45, 1.3, 1.1], skin, stroke);
  return svg;
}
// A closed fist from the side: fingers curled into the palm, thumb across the front.
function fistShape(wrist, dir, c, far) {
  const at = local(wrist, dir);
  const skin = far ? c.skinFar : c.skinLight;
  const crease = far ? "#6b4b37" : "#a5684d";
  let svg = shape([[-0.5, -3.4], [4, -4.2], [7.8, -3.6], [9.2, -0.5], [8.8, 3.2], [6.5, 4.4], [2, 4], [-0.5, 3.2]].map(at), skin, ` stroke="${crease}" stroke-width=".5" stroke-opacity=".7"`);
  if (c.ink !== GHOST.ink) svg += [-1.6, 0.6, 2.6].map((y) => line([at([5.6, y]), at([8.6, y + 0.2])], crease, 0.6, ' opacity=".6"')).join("");
  return svg + limb(at([2.2, -3.3]), at([6.8, -2.2]), [1.7, 1.6, 1.4], skin, ` stroke="${crease}" stroke-width=".5" stroke-opacity=".7"`);
}
// A fist seen end-on (forearm pointing at you): curled fingers stacked, thumb wrapped over the top.
function fistFront(center, r, c) {
  const [x, y] = center;
  const crease = "#a5684d";
  let svg = box(x - r * 0.95, y - r * 0.85, r * 1.9, r * 1.75, paint(c.skinLight), r * 0.55, ` stroke="${crease}" stroke-width=".6"`);
  svg += [-0.25, 0.2, 0.62].map((k) => line([[x - r * 0.78, y + r * k], [x + r * 0.78, y + r * k]], crease, 0.7, ' opacity=".65"')).join("");
  svg += limb([x - r * 0.75, y - r * 0.55], [x + r * 0.35, y - r * 0.62], [1.9, 1.8, 1.6], c.skinLight, ` stroke="${crease}" stroke-width=".5"`);
  return svg;
}

function legSvg(L, c, far) {
  const skin = far ? c.skinFar : c.skin;
  return limb(L.knee, L.ankle, PROFILE.shin, skin) +
    shoe(L.heel, L.toe, c, far) +
    limb(L.hip, L.knee, PROFILE.thigh, skin) +
    limb(L.hip, mid(L.hip, L.knee, 0.5), [[10, 10.4], [10.1, 10.6], [9.6, 10]], far ? c.shortsFar : c.shorts);
}
function armSvg(A, c, far, hand = true) {
  const skin = far ? c.skinFar : c.skin;
  return limb(A.shoulder, A.elbow, PROFILE.upper, skin) +
    limb(A.elbow, A.hand, PROFILE.fore, skin) +
    (hand === "fist" ? fistShape(A.hand, angle(A.elbow, A.hand), c, far) : hand ? handShape(A.hand, angle(A.elbow, A.hand), c, far) : "") +
    limb(A.shoulder, mid(A.shoulder, A.elbow, 0.36), [[7, 7.2], [6.9, 7.2], [6.6, 6.9]], far ? c.shirtFar : c.shirt);
}

// Side-view head. dir points from chin to crown; the face looks toward dir + 90.
function headSvg(center, dir, c) {
  const at = local(center, dir);
  const face = [[12, 2], [10, 7.5], [6.5, 10.5], [3, 11.2], [1, 12.8], [-1.5, 11.2], [-4, 11.4], [-6, 10.2], [-9.5, 8.6], [-11.5, 4], [-10, -3], [-6, -10], [1, -12], [8, -9.5]];
  const hair = [[13.4, 2.5], [11, -6.5], [5, -12.4], [-3, -12.6], [-8.5, -9.5], [-6.5, -5.2], [-1, -6.4], [4, -4], [7, 1], [9.4, 6], [11.6, 6.8]];
  return shape(face.map(at), c.skin) + shape(hair.map(at), c.hair) +
    dot(at([0, -2.5]), 2.8, c.skinFar) + dot(at([2.8, 7.4]), 1.35, c.ink) +
    line([at([5.6, 5.5]), at([5.6, 9.4])], c.hair, 1.4) +
    line([at([-5.6, 9.4]), at([-5.2, 11])], "#8f4f35", 1.1);
}

function sideTorso(hip, trunk, c) {
  const at = local(hip, trunk);
  const body = [[-5, -9.5], [5, -12.8], [16, -10], [28, -9], [42, -11.8], [55, -11.4], [62, -6.5], [64.5, -1], [63, 4.5], [57, 9.8], [47, 12.6], [37, 10.5], [24, 10.2], [11, 11], [1, 9.5], [-6, 3]];
  const shorts = [[-5.5, -9.8], [5, -13], [14, -11], [15.5, 0], [14, 11.2], [1, 9.8], [-6.5, 3.2]];
  const hem = [[13, -11], [13.5, 0], [12.5, 11.2]];
  return shape(body.map(at), c.shirt) + shape(shorts.map(at), c.shorts) +
    line(hem.map(at), c.shortsFar, 1.2, ' opacity=".6"') + line([at([46, 2]), at([30, 3])], c.shirtFar, 1, ' opacity=".35"');
}

function sideFigure(s, c, { nearHand = true } = {}) {
  const hip = s.anchor ? project(s.anchor, LEN.trunk, s.trunk + 180) : s.hip;
  const shoulder = project(hip, LEN.trunk, s.trunk);
  const base = s.headDir ?? s.trunk;
  const tilt = s.head ?? 0;
  const neckBase = project(hip, 61, s.trunk);
  const neck = project(neckBase, 6, base + tilt * 0.3);
  const head = project(neck, 13, base + tilt * 0.25);
  const headDir = base + tilt;
  const depth = s.depth ?? [-6, -2];
  const shift = (p) => p && [p[0] + depth[0], p[1] + depth[1]];
  const farLegSpec = s.legF ?? { ...s.legN, ankle: shift(s.legN.ankle), toe: shift(s.legN.toe) };
  const farArmSpec = s.armF ?? { ...s.armN, hand: shift(s.armN.hand) };
  const near = sideLeg(hip, s.legN), far = sideLeg(shift(hip), farLegSpec);
  const armN = sideArm(shoulder, s.armN), armF = sideArm(shift(shoulder), farArmSpec);
  const grounded = [far, near].filter((L) => Math.max(L.heel[1], L.toe[1]) > FLOOR - 8);
  const svg = grounded.map((L) => footShadow(mid(L.heel, L.toe)[0] + 2, c)).join("") +
    armSvg(armF, c, true) + legSvg(far, c, true) +
    sideTorso(hip, s.trunk, c) +
    limb(neckBase, project(head, 6, headDir + 180), [[5.2, 5.2], [4.8, 4.8]], c.skin) +
    headSvg(head, headDir, c) +
    legSvg(near, c, false) + armSvg(armN, c, false, nearHand && (s.grip ?? true));
  return {
    svg,
    pts: {
      hip, shoulder, head, neck, nose: project(head, 13, headDir + 90), core: mid(hip, shoulder, 0.3),
      knee: near.knee, ankle: near.ankle, toe: near.toe, heel: near.heel, kneeF: far.knee,
      elbow: armN.elbow, hand: armN.hand, arm: armN,
    },
  };
}

// ---------- Front and back figure ----------
function frontHead(head, c, back = false) {
  const at = (dx, dy) => [head[0] + dx, head[1] + dy];
  const faceShape = [at(0, -14), at(8.5, -11.5), at(11.5, -3), at(10.5, 5), at(7, 11), at(0, 14), at(-7, 11), at(-10.5, 5), at(-11.5, -3), at(-8.5, -11.5)];
  const ear = (side) => oval(at(side * 12, 0.5), 2.6, 4, c.skin) +
    (c.ink === GHOST.ink ? "" : line([at(side * 12.4, -1.6), at(side * 12.9, 0.5), at(side * 12.3, 2.6)], "#9a5d43", 0.8, ' opacity=".7"'));
  if (back) {
    // Back of the head: no face, hair down to the nape, a crown whorl and ears showing at the sides.
    return shape(faceShape, c.skin) +
      shape([at(0, -15.5), at(10, -12.5), at(12.6, -3), at(11.8, 5), at(8.6, 10.6), at(4, 12), at(0, 11.2), at(-4, 12), at(-8.6, 10.6), at(-11.8, 5), at(-12.6, -3), at(-10, -12.5)], c.hair) +
      (c.ink === GHOST.ink ? "" :
        `<path d="M${pt(at(1.5, -8))} a3 3 0 1 1 -3 -2.4 M${pt(at(-1.5, -10.4))} q-5 4 -7 12 M${pt(at(1.6, -5))} q4 5 5 12 M${pt(at(-0.4, -5))} q-1 7 -0.6 14" fill="none" stroke="#33594b" stroke-width=".9" stroke-linecap="round" opacity=".8"/>`) +
      ear(-1) + ear(1);
  }
  let svg = ear(-1) + ear(1) + shape(faceShape, c.skin);
  svg += shape([at(0, -15.5), at(10.5, -12.5), at(12.6, -4), at(9, -7.5), at(2, -9.5), at(-6, -8.6), at(-11.5, -4), at(-10.5, -12.5)], c.hair) +
      dot(at(-4.4, -0.5), 1.4, c.ink) + dot(at(4.4, -0.5), 1.4, c.ink) +
      line([at(-6.5, -4), at(-2.5, -4.3)], c.hair, 1.2) + line([at(2.5, -4.3), at(6.5, -4)], c.hair, 1.2) +
      line([at(0, 1), at(-1, 4.6), at(0.6, 5)], "#9a5d43", 1.1) + line([at(-3, 8.2), at(0, 9), at(3, 8.2)], "#8f4f35", 1.2);
  return svg;
}

// Side "a" is on the viewer's left (the person's right when facing you).
function frontFigure(s, c, back = false) {
  const { cx, hipY } = s;
  const shoulderY = hipY - 56;
  const shrug = s.shrug ?? [0, 0];
  const shoulders = [[cx - 21, shoulderY + 3 + shrug[0]], [cx + 21, shoulderY + 3 + shrug[1]]];
  const hips = [[cx - 10, hipY + 2], [cx + 10, hipY + 2]];
  const head = [cx, shoulderY - 24];
  const legs = hips.map((hip, i) => {
    const L = s.legs[i];
    const knee = project(hip, L.thighLen ?? LEN.thigh, L.thigh);
    const ankle = project(knee, L.shinLen ?? LEN.shin, L.shin);
    return { hip, knee, ankle };
  });
  const arms = shoulders.map((shoulder, i) => {
    const A = s.arms[i];
    const elbow = project(shoulder, LEN.upper, A.upper);
    return { shoulder, elbow, hand: project(elbow, A.foreLen ?? LEN.fore, A.fore), r: A.handR ?? 5.6 };
  });
  const ghost = c.ink === GHOST.ink;
  let svg = legs.filter((L) => L.ankle[1] > FLOOR - 16).map((L) => footShadow(L.ankle[0], c, 10)).join("");
  svg += legs.map((L) =>
    limb(L.knee, L.ankle, [[6, 6], [7.4, 7], [6, 5.6], [4.6, 4.4], [3.9, 3.9]], c.skin) +
    oval([L.ankle[0], L.ankle[1] + 4.5], 7.5, 4.6, c.ink) + oval([L.ankle[0], L.ankle[1] + 3.6], 6.2, 3.6, c.shoe) +
    (back && !ghost ? line([[L.ankle[0] - 4.5, L.ankle[1] + 1.2], [L.ankle[0], L.ankle[1] + 3], [L.ankle[0] + 4.5, L.ankle[1] + 1.2]], c.ink, 1.1, ' opacity=".55"') : "") +
    limb(L.hip, L.knee, [[10, 10], [9.6, 9.8], [8.2, 8.4], [6.6, 6.6]], c.skin) +
    (ghost ? "" : back
      // Back of the knee: a soft crease.
      ? line([[L.knee[0] - 4.5, L.knee[1] + 1], [L.knee[0], L.knee[1] + 2.4], [L.knee[0] + 4.5, L.knee[1] + 1]], "#8a5236", 0.9, ' opacity=".55"')
      : "")).join("");
  const sy = shoulderY, d = s.shrug ? (shrug[0] + shrug[1]) / 2 : 0;
  const torso = [[cx, sy - 4], [cx + 9, sy - 3 + d], [cx + 20, sy + d], [cx + 27, sy + 7 + d], [cx + 24, sy + 17], [cx + 20, sy + 30], [cx + 16.5, sy + 43],
    [cx + 19, hipY - 2], [cx, hipY], [cx - 19, hipY - 2], [cx - 16.5, sy + 43], [cx - 20, sy + 30], [cx - 24, sy + 17], [cx - 27, sy + 7 + d], [cx - 20, sy + d], [cx - 9, sy - 3 + d]];
  const shorts = [[cx - 18.5, hipY - 10], [cx + 18.5, hipY - 10], [cx + 21.5, hipY + 6], [cx + 21, hipY + 19], [cx + 2, hipY + 17], [cx, hipY + 12], [cx - 2, hipY + 17], [cx - 21, hipY + 19], [cx - 21.5, hipY + 6]];
  svg += limb([cx, sy - 2], [cx, sy - 14], [[6, 6], [5.4, 5.4]], c.skin);
  svg += shape(torso, c.shirt) + shape(shorts, c.shorts);
  svg += line([[cx - 18.5, hipY - 9], [cx + 18.5, hipY - 9]], c.shortsFar, 1.4, ' opacity=".7"');
  if (!ghost) svg += back
    // Back pockets and a centre seam on the shorts.
    ? [-1, 1].map((side) => box(cx + side * 10.5 - 4.5, hipY - 5, 9, 7.5, "none", 1.8, ` stroke="${c.shortsFar}" stroke-width="1.1"`)).join("") +
      line([[cx, hipY - 9], [cx, hipY + 12]], c.shortsFar, 1, ' opacity=".7"')
    // Front: fly seam and drawstring.
    : line([[cx, hipY - 8], [cx + 1, hipY + 4], [cx + 4, hipY + 7]], c.shortsFar, 1, ' opacity=".7"') +
      line([[cx - 2.5, hipY - 9], [cx - 3.5, hipY - 3]], "#e8eedd", 0.9, ' opacity=".8"') + line([[cx + 2.5, hipY - 9], [cx + 3.5, hipY - 3]], "#e8eedd", 0.9, ' opacity=".8"');
  if (back) {
    const [dx, dy] = s.scap ?? [0, 0];
    svg += [-1, 1].map((side) => {
      const center = [cx + side * (13 - dx), sy + 18 + dy];
      return shape([[center[0] - side * 4, center[1] - 10], [center[0] + side * 8, center[1] - 8], [center[0] + side * 3, center[1] + 4], [center[0] - side * 2, center[1] + 13]], c.blade, ' opacity=".8"');
    }).join("");
    svg += line([[cx, sy + 2], [cx, hipY - 14]], "#8a5236", 1.3, ' opacity=".45"');
  } else {
    // Collarbones and the line between the chest muscles.
    svg += line([[cx - 17, sy + 1], [cx - 3, sy + 3.5]], "#9a5d43", 1.1, ' opacity=".5"') + line([[cx + 3, sy + 3.5], [cx + 17, sy + 1]], "#9a5d43", 1.1, ' opacity=".5"') +
      line([[cx - 12, sy + 17], [cx - 2, sy + 19], [cx + 2, sy + 19], [cx + 12, sy + 17]], "#9a5d43", 1, ' opacity=".35"');
  }
  svg += arms.map((A) => limb(A.shoulder, A.elbow, PROFILE.upper, c.skin) +
    limb(A.elbow, A.hand, A.r > 6 ? [[5.4, 5.4], [5.6, 5.6], [5.2, 5.2]] : PROFILE.fore, c.skin) +
    (A.r > 6 ? fistFront(A.hand, A.r, c) : handShape(A.hand, angle(A.elbow, A.hand), c, false)) +
    limb(A.shoulder, mid(A.shoulder, A.elbow, 0.36), [[7.2, 7.2], [7, 7], [6.7, 6.7]], c.shirt)).join("");
  svg += frontHead(head, c, back);
  return {
    svg,
    pts: {
      head, shA: shoulders[0], shB: shoulders[1], elbowA: arms[0].elbow, elbowB: arms[1].elbow,
      handA: arms[0].hand, handB: arms[1].hand, hipA: hips[0], hipB: hips[1], kneeB: legs[1].knee, ankleB: legs[1].ankle,
      upperBack: [cx, shoulderY + 22],
    },
  };
}

// ---------- Props ----------
const floorLine = () => oval([160, FLOOR + 2], 132, 5, "#d5e0ce") + line([[18, FLOOR], [302, FLOOR]], C.wallEdge, 1.4);
const mat = (x1 = 46, x2 = 292) => box(x1, FLOOR - 4, x2 - x1, 7, C.mat, 3);
const chair = (x = 62, seat = 168) =>
  line([[x + 4, seat + 4], [x + 4, FLOOR - 1]], C.furniture, 5) + line([[x + 58, seat + 4], [x + 58, FLOOR - 1]], C.furniture, 5) +
  line([[x + 2, seat], [x + 64, seat]], C.furnitureDark, 8) + line([[x + 3, seat - 3], [x - 4, seat - 62]], C.furniture, 6);
const wall = (x, w = 12, top = 16) => box(x, top, w, FLOOR - top, C.wall, 2, ` stroke="${C.wallEdge}" stroke-width="1.5"`);
const counter = (x1, x2, top) =>
  box(x1, top + 4, x2 - x1 - 6, FLOOR - top - 4, "#e4eadb", 3, ` stroke="${C.wallEdge}" stroke-width="1.5"`) +
  line([[x1 - 4, top], [x2, top]], C.furnitureDark, 8);
const towelPad = (p, rx = 4, ry = 8) => oval(p, rx, ry, C.towel, ` stroke="#d8d1b6" stroke-width="1.2"`);
const pillow = (p) => oval(p, 22, 6.5, C.towel, ` stroke="#d8d1b6" stroke-width="1.2"`);

function inset(title, body, x = 14) {
  return `<g>${box(x, 12, 98, 92, "#fffefa", 10, ` stroke="${C.wallEdge}" stroke-width="1.2"`)}${label([x + 49, 26], title, 8.5, "#52695d")}${body}</g>`;
}
function topView(t, inward) {
  const elbow = [79, 50], hand = [81, 78];
  const wallX = inward ? 72 : 90;
  const body = box(0, 0, 100, 98, "#fffefa", 9, ` stroke="${C.wallEdge}" stroke-width="1"`) +
    label([50, 12], "SEEN FROM ABOVE", 7.5, "#52695d") +
    oval([50, 47], 31, 11.5, C.shirt) + dot([50, 46], 9, C.hair) + dot([50, 55], 2.6, C.skin) +
    dot([21, 48], 5.5, C.skin) + box(70, 44, 4, 10, C.towel, 1.5, ` stroke="#d8d1b6" stroke-width=".8"`) +
    dot(elbow, 5.5, C.skin) + line([elbow, hand], C.skin, 7.5) + dot(hand, 5, C.skinLight) +
    line([[wallX, inward ? 62 : 56], [wallX, 90]], inward ? "#b7aa84" : C.furnitureDark, 5) +
    label([inward ? wallX - 4 : wallX - 3, inward ? 59 : 53], inward ? "frame" : "wall", 6.5, "#52695d", inward ? "end" : "end") +
    arcArrow(elbow, 34, inward ? 74 : 104, inward ? 74 + 18 + 22 * t : 104 - 18 - 22 * t) +
    label([50, 93], inward ? "palm presses in" : "back of hand presses out", 7, ARROW);
  return `<g transform="translate(58 6) scale(.8)">${body}</g>`;
}

// ---------- Rigs ----------
const seatedLegs = { legN: { ankle: [162, 207] } };
const supine = (extra = {}) => ({
  hip: [176, 198], trunk: 180, headDir: 180, depth: [0, -3],
  legN: { ankle: [236, 207], foot: 0 }, armN: { upper: 6, fore: 3 }, ...extra,
});
const side = (keys) => (t, c) => sideFigure(keyframes(keys, t), c);
const frontView = (keys, back = false) => (t, c) => frontFigure(keyframes(keys, t), c, back);
const standingFront = (cx, armB, extra = {}) => ({
  cx, hipY: 118, legs: [{ thigh: 94, shin: 91 }, { thigh: 86, shin: 89 }],
  arms: [{ upper: 99, fore: 95 }, armB], ...extra,
});
const rotationArm = { upper: 86, fore: 64, foreLen: 12, handR: 8 };

const rigs = [
  { crop: [50, 16, 178, 202], // 0 Chair rise
    key: "hip", joint: "knee", props: () => chair(),
    figure: side([
      { hip: [112, 158], trunk: -86, head: 0, ...seatedLegs, armN: { upper: 80, fore: 25 } },
      { hip: [130, 146], trunk: -50, head: -14, ...seatedLegs, armN: { upper: 62, fore: 30 } },
      { hip: [158, 114], trunk: -90, head: 0, ...seatedLegs, armN: { upper: 92, fore: 88 } },
    ]),
  },
  { crop: [50, 62, 152, 158], // 1 Seated heel lift
    key: "ankle", joint: "ankle", props: () => chair(),
    figure: side([
      { hip: [112, 158], trunk: -88, legN: { toe: [178, 210], foot: 8 }, armN: { upper: 80, fore: 25 } },
      { hip: [112, 158], trunk: -88, legN: { toe: [178, 210], foot: 46 }, armN: { upper: 80, fore: 25 } },
    ]),
  },
  { crop: [22, 14, 238, 204], // 2 Standing side lift (front view)
    view: "front",
    key: "ankleB", joint: "hipB",
    props: () => counter(30, 132, 114),
    over: (t, e, p) => line([[p.hipA[0] - 26, p.hipA[1] - 2], [p.hipB[0] + 26, p.hipB[1] - 2]], ARROW, 1.6, ' stroke-dasharray="4 4" opacity=".7"') +
      label([p.hipB[0] + 30, p.hipB[1] - 6], "hips level", 8, ARROW, "start"),
    figure: frontView([
      standingFront(176, { upper: 81, fore: 88 }, { arms: [{ upper: 116, fore: 132 }, { upper: 81, fore: 88 }] }),
      { ...standingFront(176, { upper: 81, fore: 88 }, { arms: [{ upper: 116, fore: 132 }, { upper: 81, fore: 88 }] }), legs: [{ thigh: 94, shin: 91 }, { thigh: 66, shin: 66 }] },
    ]),
  },
  { crop: [50, 62, 152, 158], // 3 Supported elbow bend
    key: "hand", joint: "elbow",
    props: () => chair(),
    figure: (t, c) => {
      const f = sideFigure(keyframes([
        { hip: [112, 158], trunk: -88, ...seatedLegs, armN: { upper: 86, fore: 36 }, armF: { upper: 80, fore: 25 } },
        { hip: [112, 158], trunk: -88, ...seatedLegs, armN: { upper: 86, fore: -66 }, armF: { upper: 80, fore: 25 } },
      ], t), c);
      return { svg: f.svg + oval([128, 151], 21, 6.5, c.towel, ` stroke="${c.wallEdge}" stroke-width="1"`) + armSvg(f.pts.arm, c, false), pts: f.pts };
    },
  },
  { crop: [50, 8, 262, 212], // 4 Forearm turn
    key: null, joint: "elbow",
    props: () => chair(),
    figure: (t, c) => {
      const f = sideFigure({ hip: [112, 158], trunk: -84, ...seatedLegs, armN: { upper: 76, fore: 3 }, armF: { upper: 78, fore: 8 } }, c, { nearHand: false });
      // Thumb points up at the start and turns toward you as the palm rolls up.
      const hand = handShape(f.pts.hand, 0, c, false, { open: true, thumb: lerp(80, 6, t), palm: t > 0.5 });
      const table = line([[132, 146], [266, 146]], c.furnitureDark, 7) + line([[254, 150], [254, FLOOR - 1]], c.furniture, 5);
      return { svg: f.svg + table + line([[124, 139], [176, 139]], c.towel, 8) + armSvg(f.pts.arm, c, false, false) + hand, pts: f.pts };
    },
    inset: (t) => inset("FROM YOUR FINGERTIPS",
      oval([258, 66], 11, 11, C.skinFar) +
      `<g transform="rotate(${fx(90 * t)} 258 64)">${box(253, 44, 5, 26, C.skinLight, 2)}${box(258, 44, 5, 26, C.skin, 2)}${dot([258, 41], 4.2, C.skin)}</g>` +
      arcArrow([258, 64], 30, -100, -100 + 70 * Math.max(0.15, t)) +
      label([258, 99], t > 0.5 ? "palm up" : "thumb up", 8, ARROW), 209),
  },
  { crop: [50, 62, 172, 158], // 5 Seated knee extension
    key: "ankle", joint: "knee", props: () => chair(),
    figure: side([
      { hip: [112, 158], trunk: -88, legN: { thigh: 3, shin: 86, foot: 2 }, legF: { ankle: [156, 205] }, armN: { upper: 80, fore: 25 } },
      { hip: [112, 158], trunk: -88, legN: { thigh: 1, shin: 12, foot: -70 }, legF: { ankle: [156, 205] }, armN: { upper: 80, fore: 25 } },
    ]),
  },
  { crop: [106, 22, 138, 196], // 6 Shoulder blade setting (back view)
    view: "back",
    key: null, joint: null, glow: "upperBack",
    props: () => box(122, 160, 76, 8, C.furnitureDark, 3) + line([[128, 166], [128, FLOOR - 1]], C.furniture, 5) + line([[192, 166], [192, FLOOR - 1]], C.furniture, 5),
    over: (t, e, p) => [-1, 1].map((s) => arrow([p.upperBack[0] + s * 30, p.upperBack[1] - 14], [p.upperBack[0] + s * (24 - 6 * e), p.upperBack[1] - 2 + 10 * e], ARROW, 3, ` opacity="${fx(0.35 + 0.65 * e)}"`)).join("") +
      label([160, 30], "back & down", 9, ARROW),
    figure: frontView([
      { cx: 160, hipY: 156, shrug: [0, 0], scap: [0, 0], legs: [{ thigh: 98, shin: 92, thighLen: 12, shinLen: 38 }, { thigh: 82, shin: 88, thighLen: 12, shinLen: 38 }], arms: [{ upper: 100, fore: 94 }, { upper: 80, fore: 86 }] },
      { cx: 160, hipY: 156, shrug: [2.5, 2.5], scap: [3.5, 5], legs: [{ thigh: 98, shin: 92, thighLen: 12, shinLen: 38 }, { thigh: 82, shin: 88, thighLen: 12, shinLen: 38 }], arms: [{ upper: 100, fore: 94 }, { upper: 80, fore: 86 }] },
    ], true),
  },
  { crop: [56, 4, 202, 216], // 7 Outward press (front view)
    view: "front",
    key: null, joint: null, glow: "shB", push: { at: "handB", off: [3, -14], deg: 0 },
    props: () => wall(197, 12),
    over: (t, e, p) => towelPad([p.elbowB[0] - 9, p.elbowB[1] - 3], 3.5, 7),
    figure: frontView([standingFront(160, rotationArm), standingFront(160, { ...rotationArm, fore: 60 })]),
    inset: (t) => topView(t, false),
  },
  { crop: [56, 4, 202, 216], // 8 Inward press (front view)
    view: "front",
    key: null, joint: null, glow: "shB", push: { at: "handB", off: [-4, -14], deg: 180 },
    over: (t, e, p) => towelPad([p.elbowB[0] - 9, p.elbowB[1] - 3], 3.5, 7) +
      box(p.handB[0] - 17, p.handB[1] - 26, 7, 46, "#d9cfae", 3, ` stroke="#b7aa84" stroke-width="1.2"`) +
      label([p.handB[0] - 13.5, p.handB[1] - 31], "door frame", 7.5, "#7a6b45"),
    figure: frontView([standingFront(160, { ...rotationArm, fore: 74 }), standingFront(160, { ...rotationArm, fore: 78 })]),
    inset: (t) => topView(t, true),
  },
  { crop: [112, 10, 138, 210], // 9 Forward press (side view)
    key: null, joint: null, glow: "shoulder", push: { at: "hand", off: [-4, -14], deg: -10 },
    props: () => wall(193, 12),
    over: (t, e, p) => towelPad([p.hand[0] + 9, p.hand[1]], 4, 8),
    figure: side([
      { hip: [152, 114], trunk: -90, grip: "fist", legN: { ankle: [156, 207] }, armN: { upper: 91, fore: 0 }, armF: { upper: 96, fore: 92 } },
      { hip: [152, 114], trunk: -90, grip: "fist", legN: { ankle: [156, 207] }, armN: { upper: 90, fore: -2 }, armF: { upper: 96, fore: 92 } },
    ]),
  },
  { crop: [120, 10, 132, 210], // 10 Backward press (side view)
    key: null, joint: null, glow: "shoulder", push: { at: "elbow", off: [2, -16], deg: 180 },
    props: () => wall(128, 12),
    over: (t, e, p) => towelPad([p.elbow[0] - 8, p.elbow[1]], 4, 8),
    figure: side([
      { hip: [158, 114], trunk: -90, legN: { ankle: [162, 207] }, armN: { upper: 101, fore: 2 }, armF: { upper: 96, fore: 92 } },
      { hip: [158, 114], trunk: -90, legN: { ankle: [162, 207] }, armN: { upper: 102, fore: 2 }, armF: { upper: 96, fore: 92 } },
    ]),
  },
  { crop: [118, 10, 140, 210], // 11 Side press (front view)
    view: "front",
    key: null, joint: null, glow: "shB", push: { at: "elbowB", off: [4, -16], deg: 0 },
    props: () => wall(196, 12),
    over: (t, e, p) => towelPad([p.elbowB[0] + 7, p.elbowB[1]], 3.5, 8),
    figure: frontView([standingFront(160, { ...rotationArm, upper: 84 }), standingFront(160, { ...rotationArm, upper: 82 })]),
  },
  { crop: [56, 112, 286, 112], // 12 Knee press into towel
    key: null, joint: "knee", glow: "thigh", push: { at: "knee", off: [0, -24], deg: 90 }, floor: "mat",
    props: () => pillow([94, 206]) + dot([222, 205], 6.5, C.towel, ` stroke="#d8d1b6" stroke-width="1.2"`),
    figure: side([
      supine({ legN: { thigh: -4, shin: 8, foot: -62 }, legF: { ankle: [238, 205] } }),
      supine({ legN: { thigh: -1, shin: 6, foot: -96 }, legF: { ankle: [238, 205] } }),
    ]),
  },
  { crop: [60, 128, 238, 94], // 13 Bridge
    key: "hip", joint: "hip", floor: "mat", props: () => pillow([94, 206]),
    figure: side([
      supine({ anchor: [118, 198], legN: { ankle: [232, 205] } }),
      supine({ anchor: [118, 198], trunk: 156, legN: { ankle: [232, 205] } }),
    ]),
  },
  { crop: [62, 148, 212, 80], // 14 Clamshell (side-lying, viewed from the front)
    view: "front",
    key: "knee", joint: "hip", floor: "mat", props: () => pillow([98, 207]),
    figure: (t, c) => {
      const hip = [182, 192];
      const at = local(hip, 183);
      const topHip = [181, 184], bottomHip = [183, 199];
      const bottomKnee = [215, 206], feet = [247, 201];
      const topKnee = project(topHip, 40, lerp(18, -26, t));
      const head = at([82, 1]);
      const torso = [[-2, 19], [8, 17], [18, 14.5], [30, 17], [44, 20], [56, 21], [63, 14], [67, 6], [67, -6], [63, -14], [56, -18], [44, -16.5], [30, -15], [18, -14.5], [8, -16], [-2, -17], [-8, 0]].map(at);
      const shorts = [[-3, 19.5], [8, 17.5], [14, 15.6], [14, -15.2], [8, -16.6], [-3, -17.6], [-9, 0]].map(at);
      const svg =
        limb(bottomKnee, [feet[0], feet[1] + 5], PROFILE.shin, c.skinFar) + shoe([feet[0] - 2, feet[1] + 6], [feet[0] + 13, feet[1] + 8], c, true) +
        limb(bottomHip, bottomKnee, PROFILE.thigh, c.skinFar) + limb(bottomHip, mid(bottomHip, bottomKnee, 0.55), [[11, 11.5], [10.6, 11]], c.shortsFar) +
        shape(torso, c.shirt) + shape(shorts, c.shorts) +
        limb(at([64, 0]), at([72, 0]), [[5.4, 5.4], [5, 5]], c.skin) +
        `<g transform="rotate(-90 ${fx(head[0])} ${fx(head[1])})">${frontHead(head, c)}</g>` +
        limb(topKnee, feet, PROFILE.shin, c.skin) + shoe([feet[0] - 2, feet[1] - 1], [feet[0] + 13, feet[1] + 1], c, false) +
        limb(topHip, topKnee, PROFILE.thigh, c.skin) + limb(topHip, mid(topHip, topKnee, 0.55), [[11, 11.5], [10.6, 11]], c.shorts) +
        limb(at([54, 9]), [146, 203], PROFILE.upper, c.skin) + limb([146, 203], [168, 206], PROFILE.fore, c.skin) +
        handShape([168, 206], 6, c, false, true) + limb(at([54, 9]), mid(at([54, 9]), [146, 203], 0.4), [[8, 8.4], [7.4, 7.8]], c.shirt);
      return { svg, pts: { knee: topKnee, hip: topHip } };
    },
    over: () => label([244, 225], "feet together", 8, ARROW),
  },
  { crop: [100, 14, 192, 204], // 15 Supported single-leg balance
    key: "ankle", joint: "kneeF", props: () => counter(190, 300, 106),
    figure: side([
      { hip: [158, 118], trunk: -90, legN: { ankle: [164, 208], foot: 0 }, legF: { ankle: [166, 207] }, armN: { hand: [192, 103] }, armF: { hand: [190, 101] } },
      { hip: [158, 118], trunk: -90, legN: { ankle: [124, 188], foot: 50 }, legF: { ankle: [166, 207] }, armN: { hand: [192, 103] }, armF: { hand: [190, 101] } },
    ]),
    over: (t, e, p) => label([p.kneeF[0] + 14, p.kneeF[1] + 4], "soft knee", 8, ARROW, "start"),
  },
  { crop: [94, 14, 112, 204], // 16 Shallow wall sit
    key: "hip", joint: "knee", props: () => wall(106, 12),
    figure: side([
      { hip: [134, 120], trunk: -90, legN: { ankle: [166, 207] }, armN: { upper: 94, fore: 88 } },
      { hip: [135, 146], trunk: -90, legN: { ankle: [166, 207] }, armN: { upper: 75, fore: 45 } },
    ]),
  },
  { crop: [60, 138, 232, 86], // 17 Heel slide with core brace
    key: "ankle", joint: "core", floor: "mat", props: () => pillow([94, 206]),
    figure: side([
      supine({ legN: { ankle: [232, 205], foot: 0 }, legF: { ankle: [236, 203] } }),
      supine({ legN: { ankle: [262, 205], foot: -40 }, legF: { ankle: [236, 203] } }),
    ]),
  },
  { crop: [60, 138, 204, 84], // 18 Chin nod
    key: "nose", joint: "neck", floor: "mat", props: () => pillow([94, 206]),
    figure: side([
      supine({ head: 0, legF: { ankle: [236, 203] } }),
      supine({ head: 16, legF: { ankle: [236, 203] } }),
    ]),
    over: (t, e, p) => arcArrow(p.head, 24, -60, -60 + 40 * Math.max(0.2, t)),
  },
];

const trailCache = {};
function trailPoints(id) {
  const rig = rigs[id];
  return (trailCache[id] ??= Array.from({ length: 25 }, (_, i) => rig.figure(i / 24, GHOST).pts[rig.key]));
}
function trailSvg(id, t, dir) {
  const rig = rigs[id];
  if (!rig.key) return "";
  const samples = trailPoints(id);
  const current = rig.figure(t, GHOST).pts[rig.key];
  const index = Math.round(t * 24);
  const path = dir > 0 ? [...samples.slice(0, index + 1), current] : [...samples.slice(index).reverse(), current];
  const [a, b] = [path.at(-2), path.at(-1)];
  const length = path.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0);
  if (length < 4) return "";
  const tail = path.findLast((p) => Math.hypot(p[0] - b[0], p[1] - b[1]) > 4) ?? a;
  return line(path, TRAIL, 2.6, ' stroke-dasharray="4 5" opacity=".9"') + arrowHead(b, angle(tail, b), 9, TRAIL);
}

function meter(effort, [vx, vy, vw, vh]) {
  const top = vy + 20, height = vh - 42, x = vx + vw - 30;
  const level = height * 0.3 * effort;
  return box(x, top, 10, height, "#edf1e8", 5, ` stroke="${C.wallEdge}" stroke-width="1"`) +
    box(x, top + height - level, 10, level, GLOW, 5) +
    line([[x - 3, top + height * 0.7], [x + 13, top + height * 0.7]], ARROW, 1.5) +
    label([x + 5, top - 7], "EFFORT", 6.5, "#52695d") +
    label([x + 15, top + height * 0.7 + 2.5], "2–3", 7, ARROW, "start") +
    label([x + 5, top + height + 10], "gentle", 6.5, "#52695d");
}

function effortSvg(rig, pts, effort) {
  let out = "";
  const glowAt = rig.glow === "thigh" ? mid(pts.hip, pts.knee, 0.55)
    : rig.glow === "shoulder" ? [pts.shoulder[0] + 3, pts.shoulder[1] + 10] : pts[rig.glow];
  if (glowAt) out += dot(glowAt, 13, GLOW, ` opacity="${fx(0.12 + 0.38 * effort)}"`);
  if (rig.push) {
    const base = pts[rig.push.at];
    const from = [base[0] + rig.push.off[0], base[1] + rig.push.off[1]];
    out += arrow(from, project(from, 8 + 16 * effort, rig.push.deg), ARROW, 4, ` opacity="${fx(0.3 + 0.7 * effort)}"`);
  }
  return out;
}

// ---------- Muscle map (gym exercises) ----------
// Front and back of a body with the worked muscles coloured: dark orange = main, light orange = helping.
const MUSCLE = { primary: "#d2581c", secondary: "#f3a65a", idle: "#dcc9b6", body: "#efe5d8", edge: "#cbb6a1" };
const MUSCLE_SHAPES = {
  front: {
    frontDelt: [[-27, 57, 9, 9]], sideDelt: [[-30, 58, 5, 8]], chest: [[-12, 66, 13, 9]], biceps: [[-33, 82, 6, 12]],
    forearms: [[-38, 108, 5, 14]], abs: [[-5, 94, 5, 17]], obliques: [[-17, 95, 5, 13]], quads: [[-12, 147, 9, 25]],
    adductors: [[-4, 138, 3.5, 13]], calves: [[-13, 190, 5, 14]], traps: [[-12, 47, 8, 3.5]],
  },
  back: {
    traps: [[0, 58, 8, 15], [-12, 49, 10, 4]], rearDelt: [[-27, 58, 9, 9]], sideDelt: [[-30, 58, 5, 8]], triceps: [[-33, 82, 6, 12]],
    forearms: [[-38, 108, 5, 14]], midBack: [[-9, 72, 6, 9]], lats: [[-18, 86, 9, 17]], lowerBack: [[-5, 103, 5, 9]],
    glutes: [[-10, 125, 11, 10]], hamstrings: [[-12, 155, 9, 21]], calves: [[-12, 187, 7, 14]],
  },
};
function bodyOutline(cx) {
  const c = MUSCLE.body, e = ` stroke="${MUSCLE.edge}" stroke-width="1"`;
  return dot([cx, 28], 12, c, e) + box(cx - 5, 38, 10, 9, c, 2) +
    `<path d="M${cx - 30} 50 Q${cx} 42 ${cx + 30} 50 L${cx + 26} 96 Q${cx + 24} 116 ${cx + 22} 124 L${cx - 22} 124 Q${cx - 24} 116 ${cx - 26} 96 Z" fill="${c}"${e}/>` +
    [-1, 1].map((s) => line([[cx + s * 30, 54], [cx + s * 35, 88], [cx + s * 39, 124]], c, 11) +
      line([[cx + s * 12, 122], [cx + s * 13, 168], [cx + s * 13, 206]], c, 18) + oval([cx + s * 15, 210], 7, 3.5, c)).join("");
}
function muscleSide(cx, view, worked) {
  let out = bodyOutline(cx);
  for (const [name, shapes] of Object.entries(MUSCLE_SHAPES[view])) {
    const fill = worked.primary.includes(name) ? MUSCLE.primary : worked.secondary.includes(name) ? MUSCLE.secondary : MUSCLE.idle;
    for (const [dx, y, rx, ry] of shapes) for (const s of dx ? [-1, 1] : [1]) out += oval([cx + s * dx, y], rx, ry, fill);
  }
  return out;
}
function muscleMap(id, compact = false) {
  const worked = moves[id].muscles ?? { primary: [], secondary: [] };
  let out = muscleSide(105, "front", worked) + muscleSide(215, "back", worked);
  if (!compact) {
    out += label([105, 226], "Front", 9, "#52695d") + label([215, 226], "Back", 9, "#52695d");
    out += dot([20, 14], 4, MUSCLE.primary) + label([28, 17], "Main", 8, "#52695d", "start") +
      dot([62, 14], 4, MUSCLE.secondary) + label([70, 17], "Helping", 8, "#52695d", "start");
  }
  // Thumbnails crop to the two bodies so they read at small sizes.
  return `<svg aria-hidden="true" focusable="false" viewBox="${compact ? "62 12 196 206" : "0 0 320 232"}" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

function scene(id, t, { effort = 0, ghost = false, trail = 0, compact = false } = {}) {
  if (!rigs[id]) return muscleMap(id, compact);
  const rig = rigs[id];
  const figure = rig.figure(t, C);
  const crop = rig.crop ?? [0, 0, 320, 230];
  let out = floorLine() + (rig.floor === "mat" ? mat() : "") + (rig.props?.(t, effort) ?? "");
  if (ghost && !compact) out += `<g opacity=".3">${rig.figure(0, GHOST).svg}</g>`;
  if (trail && !compact) out += trailSvg(id, t, trail);
  out += figure.svg + (rig.over?.(t, effort, figure.pts) ?? "");
  if (moves[id].iso) out += effortSvg(rig, figure.pts, effort);
  const joint = figure.pts[rig.joint];
  if (joint) out += dot(joint, 5.5, C.ink) + dot(joint, 3.3, C.lime);
  if (!compact) {
    if (rig.inset) out += rig.inset(t, effort);
    if (moves[id].iso) out += meter(effort, crop);
  }
  return `<svg aria-hidden="true" focusable="false" viewBox="${crop.join(" ")}" xmlns="http://www.w3.org/2000/svg">${shadeDefs}${out}</svg>`;
}

// Still illustration: phase 0 is the start position, phase 1 the end or effort position.
function pose(id, phase = 0) {
  const iso = Boolean(moves[id].iso);
  return scene(id, phase, { effort: iso ? phase : 0, ghost: phase > 0 && !iso, trail: phase > 0 && !iso ? 1 : 0 });
}
// Which way the person faces in the demo: "front" (facing you), "back" (seen from behind) or "side".
const viewOf = (id) => rigs[id]?.view ?? "side";
const thumb = (id) => scene(id, 1, { effort: moves[id].iso ? 1 : 0, compact: true });

// ---------- Demo timeline ----------
function demoPhases(id) {
  const m = moves[id];
  const { move, hold, back } = m.tempo;
  const iso = Boolean(m.iso);
  return [
    { name: "Get ready", step: 0, dur: 1.5, from: 0, to: 0 },
    { name: m.gym ? m.phases[0] : iso ? "Press gently" : "Move", step: 1, dur: move, from: 0, to: 1 },
    ...(hold ? [{ name: "Hold", step: 1, dur: hold, from: 1, to: 1, hold: true }] : []),
    { name: m.gym ? m.phases[1] : iso ? "Release slowly" : "Return", step: 2, dur: back, from: 1, to: 0 },
    { name: "Relax", step: 2, dur: 1, from: 0, to: 0 },
  ];
}
const demoLength = (id) => demoPhases(id).reduce((sum, phase) => sum + phase.dur, 0);

function demoFrame(id, seconds, still = false) {
  const phases = demoPhases(id);
  const total = demoLength(id);
  let time = ((seconds % total) + total) % total;
  let index = 0;
  while (index < phases.length - 1 && time >= phases[index].dur) time -= phases[index++].dur;
  const phase = phases[index];
  const fraction = Math.min(1, time / phase.dur);
  const t = still ? phase.to : lerp(phase.from, phase.to, ease(fraction));
  const moving = phase.from !== phase.to;
  const iso = Boolean(moves[id].iso);
  const count = phase.hold ? Math.max(1, Math.ceil(phase.dur - time)) : moving ? Math.min(Math.floor(time) + 1, Math.round(phase.dur)) : 0;
  const trail = iso ? 0 : moving ? Math.sign(phase.to - phase.from) : t > 0.98 ? 1 : 0;
  return {
    // Drawn only when needed: the 3D figure uses t and effort instead.
    get svg() { return scene(id, t, { effort: iso ? t : 0, ghost: !iso && t > 0.02, trail }); },
    t, effort: iso ? t : 0, name: phase.name, count, hold: Boolean(phase.hold), step: phase.step, index, fraction,
    remaining: (phase.dur - time) * 1000, start: seconds - time,
  };
}
const phaseStart = (id, step) => {
  let time = 0;
  for (const phase of demoPhases(id)) {
    if (phase.step === step) return time;
    time += phase.dur;
  }
  return 0;
};
