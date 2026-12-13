function partialSets(entry, id) {
  for (const [pair, sets] of Object.entries(entry.pairSets || {})) {
    if (pair.split("-").includes(String(id))) return sets;
  }
  return 0;
}

function movementStatus(entry, id) {
  if (entry.done.includes(id)) return "complete";
  if (partialSets(entry, id) || entry.skipped?.includes(id) || entry.counts?.[id]?.some((n) => n > 0)) return "partial";
  return "";
}

function activityTotals(entry) {
  const total = { complete: 0, partial: 0 };
  if (!entry) return total;
  for (let id = 0; id < moves.length; id++) {
    const status = movementStatus(entry, id);
    if (status) total[status]++;
  }
  return total;
}

function weekStrip(now = new Date(), length = 7) {
  const days = Array.from({ length }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - length + i + 1, 12);
    return { date, ...activityTotals(dayData[day(date)]) };
  });
  const total = days.reduce((sum, entry) =>
    ({ complete: sum.complete + entry.complete, partial: sum.partial + entry.partial }),
    { complete: 0, partial: 0 });
  const numericDate = (date) => date.toLocaleDateString("en", { month: "short", day: "numeric" });
  return `<section class="week panel">
    <div class="section-heading"><h2>Last ${length} days</h2></div>
    <p class="chart-summary"><span class="legend-complete"><b>${total.complete}</b> complete</span> <span class="legend-partial"><b>${total.partial}</b> partial</span></p>
    <div class="bars ${length > 7 ? "dense" : ""}" aria-hidden="true">${days.map(({ date, complete, partial }, i) =>
      `<div><div class="bar-track" title="${numericDate(date)} · ${complete} complete · ${partial} partial">
        <span class="bar-partial" style="--value:${partial}"></span>
        <span class="bar-complete" style="--value:${complete}"></span></div>
        ${length === 7 || i === 0 || i === length - 1 ? `<small>${length === 7 ? date.toLocaleDateString("en", { weekday: "narrow" }) : date.getDate()}</small>` : ""}
      </div>`).join("")}</div>
    <details class="chart-detail"><summary>View daily totals</summary><ul>${days.map(({ date, complete, partial }) =>
      `<li>${numericDate(date)} · ${complete} complete · ${partial} partial</li>`).join("")}</ul></details>
  </section>`;
}
