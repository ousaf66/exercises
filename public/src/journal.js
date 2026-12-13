let pendingImport = null;
let chartRange = 7;
const historyFilters = { range: "", status: "", move: "" };
const journalLabels = {
  pain: "Pain today · 0 none, 10 worst",
  slip: "Shoulder stability",
  after: "Morning after last session",
};

function optionsMarkup(options, current, placeholder) {
  return `<option value="">${placeholder}</option>` + options.map(([value, name]) =>
    `<option value="${esc(value)}" ${value === current ? "selected" : ""}>${esc(name)}</option>`).join("");
}

function journalField(id) {
  const options = symptomOptions[id].map((value) => [value, value]);
  return `<label>${journalLabels[id]}<select id="${id}">${optionsMarkup(options, record()[id], "Choose…")}</select></label>`;
}

function activity(r, idFilter = "", statusFilter = "") {
  return moves.flatMap(({ name }, id) => {
    const status = movementStatus(r, id);
    if (!status || (idFilter !== "" && +idFilter !== id) || (statusFilter && statusFilter !== status)) return [];
    const label = status === "complete" ? "✓ " : r.skipped?.includes(id) ? "Skipped · " : "In progress · ";
    const sets = status === "partial" && partialSets(r, id);
    return [label + name + (sets ? ` · ${sets}/3 sets` : "") + (r.counts?.[id]?.some(Boolean) ? " · " + totals(r, id) : "")];
  });
}

function journalRows(filter = historyFilters) {
  const oldest = new Date();
  oldest.setDate(oldest.getDate() - (Number(filter.range) - 1));
  return Object.entries(dayData).sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([stamp, entry]) => {
      if (filter.range && (stamp < day(oldest) || stamp > day())) return [];
      const moves = activity(entry, filter.move, filter.status);
      const checkIn = entry.logged && !filter.move && !["complete", "partial"].includes(filter.status);
      if (filter.status === "check-in" ? !checkIn : !checkIn && !moves.length) return [];
      return [{ stamp, entry, moves: filter.status === "check-in" ? [] : moves, checkIn }];
    });
}

function checkInSummary(entry) {
  return `Pain ${entry.pain || "unanswered"} · Shoulder ${entry.slip || "unanswered"} · Next morning ${entry.after || "unanswered"}`;
}

function symptomAlert(entry) {
  if (!entry.logged) return "";
  if (entry.slip === "Dislocated") return "Seek urgent medical care. Do not try to put it back.";
  if (entry.after === "Worse" || ["Felt unstable", "Slipped partly out"].includes(entry.slip))
    return "Pause provoking movements and seek a clinical review.";
  return "";
}

function renderHistory() {
  const rows = journalRows();
  return rows.length ? rows.map(({ stamp, entry, moves, checkIn }) =>
    `<article class="log">
      <time datetime="${stamp}">${stamp}</time>
      ${moves.length ? `<ul>${moves.map((move) => `<li>${esc(move)}</li>`).join("")}</ul>` : ""}
      ${checkIn ? `<p>${esc(checkInSummary(entry))}</p>${entry.note ? `<p class="note">${esc(entry.note)}</p>` : ""}` : ""}
    </article>`).join("") : "<p>No history matches these filters.</p>";
}

function historyFilter(key, title, options, placeholder) {
  return `<label>${title}<select onchange="filterHistory('${key}', this.value)">${optionsMarkup(options, historyFilters[key], placeholder)}</select></label>`;
}

function filterHistory(key, value) {
  historyFilters[key] = value;
  $("history-results").innerHTML = renderHistory();
}

function changeChart(value) {
  chartRange = Number(value);
  $("journal-chart").innerHTML = weekStrip(new Date(), chartRange);
}

function journal() {
  const alert = symptomAlert(record());
  return `${heading("Journal", "Track symptoms, recovery and movement over time.")}
  <div class="journal-grid">
    <section class="panel"><h2>Daily check-in</h2>
      <p class="quiet">${currentDate}</p>
      ${alert ? `<div class="warn inline-warn" role="alert">${alert}</div>` : ""}
      ${Object.keys(symptomOptions).map(journalField).join("")}
      <label>What changed?<textarea id="note" rows="3" maxlength="800" placeholder="Which movement, side or symptom?">${esc(record().note)}</textarea></label>
      <button class="primary full" onclick="logDay()">Save check-in</button><p role="status" id="msg"></p>
    </section>
    <div>
      <section class="panel chart-control"><label>Progress period<select onchange="changeChart(this.value)">
        <option value="7" ${chartRange === 7 ? "selected" : ""}>Last 7 days</option>
        <option value="30" ${chartRange === 30 ? "selected" : ""}>Last 30 days</option></select></label></section>
      <div id="journal-chart">${weekStrip(new Date(), chartRange)}</div>
      <section class="panel"><h2>Backups</h2><p>Keep a private copy of your journal and weekly plan.</p>
        <div class="backup-actions">
          <button onclick="backup()">Export backup</button>
          <label class="file-label">Restore from file<input id="backup-file" type="file" accept=".json,application/json" onchange="readBackup(this.files[0]); this.value=''"></label>
        </div>
        <p id="backup-message" role="status"></p><div id="import-preview"></div>
      </section>
    </div>
  </div>
  <section class="panel history"><div class="section-heading"><h2>History</h2>
    <button onclick="downloadSummary()">Download summary</button></div>
    <div class="filter-grid history-filters">
      ${historyFilter("range", "Dates", [["7", "Last 7 days"], ["30", "Last 30 days"]], "All dates")}
      ${historyFilter("status", "Activity", [["complete", "Completed"], ["partial", "Partial or skipped"], ["check-in", "Check-ins"]], "All activity")}
      ${historyFilter("move", "Exercise", moves.map(({ name }, id) => [String(id), name]), "All exercises")}
    </div><div id="history-results" aria-live="polite">${renderHistory()}</div>
  </section>`;
}

function logDay() {
  if (!currentDay()) return;
  const r = record();
  for (const [field, options] of Object.entries(symptomOptions)) {
    const value = $(field).value;
    r[field] = options.includes(value) ? value : "";
  }
  r.note = $("note").value.slice(0, 800);
  r.logged = true;
  const saved = save();
  go(2);
  $("msg").textContent = [symptomAlert(r), saved ? "Check-in recorded." : "Check-in is only in this window."].filter(Boolean).join(" ");
}

function download(name, contents, type) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([contents], { type }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function backupContents() {
  const journal = Object.fromEntries(Object.entries(dayData).filter(([stamp]) => hasJournalRecord(stamp)));
  const data = { format: "MoveWell", version: 1, journal };
  if (!weekReadError) data.weeklyPlan = customWeek;
  return data;
}

function backup() {
  download(`MoveWell-${currentDate}.json`, JSON.stringify(backupContents(), null, 2), "application/json");
}

function downloadSummary() {
  const rows = journalRows();
  const lines = rows.flatMap(({ stamp, entry, moves, checkIn }) =>
    [stamp, ...moves, ...(checkIn ? [checkInSummary(entry), entry.note || ""] : []), ""]);
  download(`MoveWell-summary-${currentDate}.txt`, ["MoveWell · Progress summary", "", ...lines].join("\n"), "text/plain");
}

function hasJournalRecord(stamp) {
  const entry = dayData[stamp];
  return Boolean(entry && (entry.done.length || Object.keys(entry).some((field) => field !== "done")));
}

function importPreview(backup, restorePlan = false) {
  const dates = Object.keys(backup.journal).sort();
  const duplicates = dates.filter(hasJournalRecord).length;
  const datePreview = dates.length ? `<b>${dates.length} ${dates.length === 1 ? "date" : "dates"} · ${dates[0]} to ${dates.at(-1)}</b>
    <p>${duplicates} ${duplicates === 1 ? "date overlaps" : "dates overlap"} with this journal.</p>
    ${journalReadError ? '<p>The saved journal is unreadable. Confirming restore will replace the unreadable data.</p>' : ""}
    ${duplicates ? `<label>Overlapping dates<select id="import-mode"><option value="keep">Keep this journal’s dates</option>
      <option value="replace">Replace matching dates with the backup</option></select></label>` : ""}`
    : "<p>No journal dates to import.</p>";
  const week = backup.weeklyPlan;
  const planPreview = week === undefined ? "" : `<details>
    <summary>${week === null ? "Starter schedule" : "Custom weekly plan"}</summary>
    <ul>${weekOrder.map((i) => `<li><b>${weekdays[i]}</b> · ${(week || defaultWeek)[i]
      .map((id) => moves[id].name).join(" · ") || "Recovery"}</li>`).join("")}</ul></details>
    <label class="import-choice"><input type="checkbox" id="import-plan" ${restorePlan ? "checked" : ""}> Restore the backup’s weekly plan</label>`;
  return `<div class="restore-preview">${datePreview}${planPreview}
    <div class="backup-actions"><button onclick="cancelImport()">Cancel</button>
      <button class="primary" onclick="confirmImport()">Confirm restore</button></div></div>`;
}

let importRequest = 0;
async function readBackup(file) {
  const request = ++importRequest;
  pendingImport = null;
  $("import-preview").innerHTML = "";
  $("backup-message").textContent = "";
  if (!file) return;
  try {
    if (file.size > 5_000_000) throw Error("The file is larger than 5 MB.");
    const raw = await file.text();
    if (request !== importRequest || page !== 2 || !currentDay()) return;
    const data = parseBackup(JSON.parse(raw));
    if (!Object.keys(data.journal).length && data.weeklyPlan === undefined) {
      throw Error("The file does not contain any backup data.");
    }
    pendingImport = data;
    $("import-preview").innerHTML = importPreview(data);
    $("backup-message").textContent = "Backup ready to review.";
  } catch {
    if (request !== importRequest || page !== 2) return;
    pendingImport = null;
    $("backup-message").textContent = "This file isn’t a valid MoveWell backup or exceeds 5 MB. Your data is unchanged.";
  }
}

function cancelImport() {
  importRequest++;
  pendingImport = null;
  $("import-preview").innerHTML = "";
  $("backup-message").textContent = "";
}

function confirmImport() {
  if (!currentDay() || !pendingImport) return;
  const entries = Object.entries(pendingImport.journal);
  const restorePlan = pendingImport.weeklyPlan !== undefined && $("import-plan")?.checked;
  if (!entries.length && !restorePlan) {
    $("backup-message").textContent = "Select the weekly plan to restore it.";
    return;
  }
  if (entries.length) {
    const next = { ...dayData };
    const replace = $("import-mode")?.value === "replace";
    for (const [stamp, entry] of entries) {
      if (replace || !hasJournalRecord(stamp)) next[stamp] = entry;
    }
    const restored = saveJournal(next, true);
    refreshNotice();
    if (!restored) {
      $("backup-message").textContent = "Restore couldn’t be saved. Your data is unchanged.";
      return;
    }
  }
  if (restorePlan && !saveWeek(pendingImport.weeklyPlan)) {
    const message = entries.length ? "Journal restored. MoveWell couldn’t save the weekly plan."
      : "MoveWell couldn’t save the weekly plan.";
    pendingImport.journal = {};
    go(2);
    $("import-preview").innerHTML = importPreview(pendingImport, true);
    $("backup-message").textContent = message + " Try again, or reopen MoveWell if another window changed the plan.";
    return;
  }
  cancelImport();
  go(2);
  $("backup-message").textContent = restorePlan
    ? (entries.length ? "Journal and weekly plan restored." : "Weekly plan restored.")
    : "Journal restored.";
}
