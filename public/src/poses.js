const staticDemonstration = (id) => id === 4;
const poseDescriptions = [
  ["Sitting on a stable chair with both feet flat.", "Standing tall in front of the chair with both feet in place."],
  ["Seated with feet flat.", "Heels lifted slightly with the balls of both feet on the floor."],
  ["Standing beside a counter with the right hand resting on it.", "One leg lifted to the side while the supporting foot and right hand stay in place."],
  ["Seated with the upper arm against the body and supported by a cushion.", "The elbow bends as the supported upper arm stays still."],
  ["The forearm is supported on a towel, with the thumb pointing up.", "The same forearm stays supported with the palm facing up."],
  ["Seated with both feet resting on the floor.", "One lower leg lifts while the thigh stays supported and the other foot stays down."],
];

function project([x, y], length, degrees) {
  const radians = degrees * Math.PI / 180;
  return [x + length * Math.cos(radians), y + length * Math.sin(radians)];
}

function kneeBetween(hip, ankle, thigh = 55, shin = 53) {
  const dx = ankle[0] - hip[0];
  const dy = ankle[1] - hip[1];
  const distance = Math.hypot(dx, dy);
  const along = (thigh ** 2 - shin ** 2 + distance ** 2) / (2 * distance);
  const bend = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
  return [hip[0] + (dx * along + dy * bend) / distance, hip[1] + (dy * along - dx * bend) / distance];
}

function pose(id, phase = 0) {
  const ink = "#193f35", shorts = "#265749", shirt = "#43856a";
  const skin = "#bb7956", skinLight = "#d9a17d", far = "#8e694f";
  const shoe = "#edf2d8", furniture = "#a5b5a0", marker = "#d2eb8f";
  const points = (items) => items.map((p) => p.map((n) => Number(n).toFixed(1)).join(",")).join(" ");
  const line = (items, color, width) =>
    `<polyline points="${points(items)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = ([x, y], radius, fill) =>
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="${fill}"/>`;
  const ellipse = ([x, y], rx, ry, fill) =>
    `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
  const joint = (p) => dot(p, 5.5, ink) + dot(p, 3.3, marker);
  const ground = ellipse([123, 198], 96, 6, "#d5e0ce") + line([[21, 198], [219, 198]], "#b8c9b5", 1.2);
  const head = (neck, frontal = false) => {
    const center = [neck[0] + (frontal ? 0 : 3), neck[1] - 17];
    const [x, y] = center;
    return line([neck, [x, y + 10]], skin, 11) +
      (!frontal ? dot([x + 12, y + 2], 3, skinLight) : "") +
      ellipse(center, 12, 15, skin) +
      `<path d="M${x - 12} ${y + 2} Q${x - 16} ${y - 18} ${x + 4} ${y - 16} Q${x + 12} ${y - 14} ${x + 12} ${y - 7} Q${x + 4} ${y - 10} ${x - 6} ${y - 4} L${x - 8} ${y + 3} Z" fill="${ink}"/>`;
  };

  let art;
  if (id === 4) {
    const palm = phase >= 0.5;
    art = line([[25, 153], [213, 153]], furniture, 7) +
      line([[36, 158], [36, 195], [203, 195], [203, 158]], "#b8c9b5", 4) +
      line([[61, 143], [176, 143]], "#c0d59b", 14) +
      line([[70, 132], [134, 112], [158, 98]], skin, 29);
    art += palm
      ? ellipse([153, 87], 21, 24, skinLight) +
        Array.from({ length: 4 }, (_, index) => line([[139 + index * 10, 81], [136 + index * 12, 59 - (index === 1 || index === 2 ? 8 : 0)]], skinLight, 9)).join("") +
        line([[141, 92], [120, 77]], skinLight, 11) + line([[142, 89], [158, 84], [164, 87]], "#a5684d", 1.6)
      : line([[158, 101], [165, 72], [161, 54]], skinLight, 18) +
        line([[153, 92], [143, 72], [146, 52]], skinLight, 10) +
        line([[166, 77], [164, 59]], "#a5684d", 1.6);
  } else if (id === 2) {
    const hipX = 118 - 11 * phase;
    const movingHip = [hipX + 11, 91];
    const movingKnee = project(movingHip, 45, 90 - 14 * phase);
    const movingAnkle = project(movingKnee, 53, 90 - 16 * phase);
    const supportHip = [hipX - 11, 91];
    const supportKnee = [106, 139];
    const supportAnkle = [103, 189];
    art = ground +
      line([[23, 105], [76, 105]], furniture, 8) +
      line([[28, 109], [28, 194], [65, 194], [65, 109]], furniture, 5) +
      line([movingHip, movingKnee], shorts, 19) + line([movingKnee, movingAnkle], skin, 13) +
      line([movingAnkle, [movingAnkle[0] + 10, movingAnkle[1] + 3]], shoe, 12) +
      line([supportHip, supportKnee], shorts, 20) + line([supportKnee, supportAnkle], skin, 13) +
      line([supportAnkle, [94, 192]], shoe, 12) +
      line([[hipX, 88], [hipX, 53]], shirt, 34) +
      line([[hipX - 15, 53], [hipX - 25, 77], [66, 99]], skin, 10) +
      line([[hipX + 15, 53], [hipX + 22, 80], [hipX + 22, 100]], skin, 10) +
      head([hipX, 50], true) + joint(movingHip);
  } else {
    const rise = id === 0 ? phase : 0;
    const hip = [95 + 54 * rise, 132 - 53.7 * rise];
    const ankle = id === 1 ? project([170, 193], 24, 197 + 23 * phase) : [149, 187];
    const knee = kneeBetween(hip, ankle);
    const extending = id === 5;
    const raisedAnkle = extending ? project(knee, 53, 90 - 58 * phase) : ankle;
    const toe = id === 1 ? [170, 193] : [raisedAnkle[0] + 19, raisedAnkle[1] + 5 - (extending ? 12 * phase : 0)];
    const shoulder = [hip[0] + Math.sin(rise * Math.PI) * 25 + 3, hip[1] - Math.sqrt(52 ** 2 - (Math.sin(rise * Math.PI) * 25) ** 2)];
    const elbow = project(shoulder, 27, 82 + (id === 0 ? rise * 6 : 0));
    const hand = project(elbow, 28, id === 3 ? 56 - 128 * phase : 59 + rise * 19);
    const away = (p) => [p[0] - 8, p[1] + 1];
    const nearLeg = [hip, knee, raisedAnkle];
    art = ground +
      line([[54, 195], [54, 146], [117, 146], [117, 195]], furniture, 5) +
      line([[54, 144], [49, 94]], furniture, 6) +
      line([[53, 141], [120, 141]], "#7f9a89", 7) +
      line([away(hip), away(knee)], "#1b483d", 20) +
      line([away(knee), away(ankle)], far, 14) +
      line([away(ankle), away(extending ? [168, 192] : toe)], "#a9b99f", 11) +
      line(nearLeg.slice(0, 2), shorts, 22) +
      line(nearLeg.slice(1), skin, 16) +
      line([raisedAnkle, toe], ink, 14) + line([raisedAnkle, toe], shoe, 10) +
      line([hip, shoulder], shirt, 28) + head(shoulder) +
      (id === 3 ? line([[72, 109], [101, 109]], "#b8cda5", 15) : "") +
      line([shoulder, elbow, hand], skin, 11) + dot(hand, 6, skinLight) +
      joint(id === 3 ? elbow : id === 1 ? ankle : knee);
  }
  return '<svg aria-hidden="true" focusable="false" viewBox="0 -16 240 236" xmlns="http://www.w3.org/2000/svg">' + art + "</svg>";
}
