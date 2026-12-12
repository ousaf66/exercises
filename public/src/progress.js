function weekStrip(now = new Date()) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - i,
      12,
    );
    const stamp = day(date),
      count = data[stamp]?.done?.length || 0;
    days.push({
      stamp,
      count,
      name: date.toLocaleDateString("en", { weekday: "short" }),
    });
  }
  const total = days.reduce((n, d) => n + d.count, 0);
  return (
    '<section class="week"><div class=row><b>Last 7 days</b><small>' +
    total +
    (total === 1 ? " move" : " moves") +
    " completed</small></div><div class=bars>" +
    days
      .map(
        ({ stamp, count, name }) =>
          '<div title="' +
          stamp +
          '"><span style="height:' +
          (6 + count * 6) +
          'px"></span><strong>' +
          count +
          "</strong>" +
          name +
          "</div>",
      )
      .join("") +
    "</div></section>"
  );
}
let reps = 0;
function countRep(delta) {
  reps = Math.max(0, reps + delta);
  $("reps").textContent = reps;
}
function counter() {
  return '<div class="row counter"><button aria-label="Subtract a repetition" onclick="countRep(-1)">−</button><div><strong id="reps" aria-live="polite">0</strong> reps counted</div><button aria-label="Add a repetition" onclick="countRep(1)">+</button></div>';
}
