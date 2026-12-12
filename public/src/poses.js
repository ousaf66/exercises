function pose(i, end) {
  let art = "",
    line = (p, c = "#174e49", w = 10) =>
      (art +=
        '<polyline points="' +
        p +
        '" fill="none" stroke="' +
        c +
        '" stroke-width="' +
        w +
        '" stroke-linecap="round" stroke-linejoin="round"/>'),
    dot = (x, y, r = 6, c = "#ee784a") =>
      (art +=
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        r +
        '" fill="' +
        c +
        '"/>'),
    skin = "#bb754e",
    mint = "#329d82",
    chair = "#90a9a0",
    e = end;
  line("12,163 148,163", "#bed6cb", 2);
  if (i === 4) {
    line("12,130 148,130", chair, 5);
    line("78,145 78,96", skin, 24);
    if (e) {
      line("78,98 78,67", skin, 41);
      for (let j = 0; j < 4; j++)
        line(
          62 + 11 * j + ",66 " + (62 + 11 * j) + "," + [36, 27, 24, 31][j],
          skin,
          9,
        );
      line("64,87 44,63", skin, 11);
      line("65,79 82,74 91,78", "#884931", 2);
    } else {
      line("78,99 78,34", skin, 18);
      line("78,78 67,51 67,25", skin, 11);
      line("86,57 86,33", "#915435", 2);
    }
    line("64,107 92,107", mint, 6);
  } else if (i === 2) {
    line("12,81 44,81 44,159", chair, 5);
    line("62,54 46,73 24,76", skin, 8);
    line("95,55 102,86 102,98", skin, 8);
    line("78,55 78,94", mint, 35);
    dot(78, 27, 14, skin);
    line("68,96 68,126 68,154 58,156");
    line(e ? "88,96 103,123 118,148 127,150" : "88,96 88,126 88,154 98,156");
    dot(68, 126);
    dot(88, 95);
  } else {
    let stand = i === 0 && e,
      hip = stand ? 80 : 49,
      hy = stand ? 88 : 104,
      sy = stand ? 43 : 60,
      k = stand ? 80 : 93;
    line("24,159 24,111 74,111 74,159", chair, 5);
    line("24,111 24,68", chair, 5);
    line(hip + "," + hy + " " + hip + "," + sy, mint, 25);
    dot(hip + 2, sy - 24, 13, skin);
    let foot =
      i === 5 && e
        ? "139,121 148,112"
        : i === 1 && e
          ? "93,143 112,157"
          : k + ",155 " + (k + 18) + ",156";
    line(hip + "," + hy + " " + k + "," + hy + " " + foot, "#174e49", 13);
    let elbow = sy + 24;
    line(
      hip +
        "," +
        sy +
        " " +
        (hip + 4) +
        "," +
        elbow +
        " " +
        (i === 3 ? (e ? "81,63" : "66,116") : stand ? "86,92" : "79,92"),
      skin,
      8,
    );
    if (i === 3) dot(hip + 4, elbow);
    else if (i === 1) dot(93, e ? 143 : 155);
    else dot(k, hy);
  }
  return (
    '<svg aria-hidden="true" viewBox="0 0 160 180" style="background:#e6f2eb">' +
    art +
    "</svg>"
  );
}
