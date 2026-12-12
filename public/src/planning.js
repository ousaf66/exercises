const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekOrder = [1, 2, 3, 4, 5, 6, 0];
const filters = { area: "", equipment: "", position: "", sides: "" };
let preview = null;
let draftWeek = null;
let reviewWeek = false;
let planMessage = "";

function previewPlan(id) {
  preview = id;
  draftWeek = null;
  go(1);
}

function plan() {
  const week = customWeek || defaultWeek;
  if (draftWeek) return weeklyEditor();
  if (preview !== null) {
    const items = preview === 3 ? week[new Date().getDay()] : sessions[preview] || [];
    return `<button class="text-button" onclick="previewPlan(null)">← Back to plan</button>
      ${heading(preview === 3 ? "Custom session" : labels[preview] || "Recovery day", "Session preview")}
      <section class="panel">${items.length ? `<ol>${items.map((id) => `<li><b>${moves[id][0]}</b> · ${moves[id][2]}</li>`).join("")}</ol>`
        : "<p>A day without scheduled exercises.</p>"}
      <button class="primary" onclick="choose(${preview})">Use this plan today</button></section>${safety}`;
  }
  const weekday = new Date().getDay();
  return `${heading("Your plan", "Review today’s routine and organize your week.")}
    ${planMessage || weekReadError ? `<p role="status">${planMessage || "Your custom week could not be read. The starter schedule is displayed."}</p>` : ""}
    <div class="plan-layout">
      <section class="panel plan-today"><h2>Plan for today</h2><p>${todaySelection().label}</p>
        <div class="plan-options">${labels.map((label, id) => `<button onclick="previewPlan(${id})">${label} <span aria-hidden="true">›</span></button>`).join("")}
        <button onclick="previewPlan(-1)">Recovery day <span aria-hidden="true">›</span></button>
        ${customWeek?.[weekday].length ? '<button onclick="previewPlan(3)">Custom session <span aria-hidden="true">›</span></button>' : ""}
      </div></section>
      <section class="panel"><div class="section-heading"><h2>Weekly schedule</h2>
        <button class="text-button" onclick="editWeek()">Edit week</button></div>
        ${weekOrder.map((i) => `<div class="week-row ${i === weekday ? "is-today" : ""}">
          <b>${weekdays[i]}${i === weekday ? " · Today" : ""}</b>
          <span>${week[i].map((id) => moves[id][0]).join(" · ") || "Recovery"}</span></div>`).join("")}
      </section>
    </div>${safety}`;
}

function editWeek(reset = false) {
  if (!currentDay()) return;
  draftWeek = (reset ? defaultWeek : customWeek || defaultWeek).map((items) => [...items]);
  reviewWeek = reset;
  planMessage = "";
  go(1);
}

function reviewPlan(value) {
  reviewWeek = value;
  planMessage = "";
  go(1);
}

function leavePlan() {
  draftWeek = null;
  reviewWeek = false;
  planMessage = "";
  go(1);
}

function editorDay(i) {
  const items = draftWeek[i];
  return `<section class="panel"><h2>${weekdays[i]}</h2>
    ${items.length ? `<ol class="edit-list">${items.map((id, index) => `<li><b>${moves[id][0]}</b>
      ${reviewWeek ? "" : `<div class="edit-controls">
        <button aria-label="Move ${moves[id][0]} up on ${weekdays[i]}" onclick="moveInWeek(${i},${index},-1)" ${index === 0 ? "disabled" : ""}>↑</button>
        <button aria-label="Move ${moves[id][0]} down on ${weekdays[i]}" onclick="moveInWeek(${i},${index},1)" ${index === items.length - 1 ? "disabled" : ""}>↓</button>
        <button aria-label="Remove ${moves[id][0]} from ${weekdays[i]}" onclick="moveInWeek(${i},${index},0)">×</button>
      </div>`}</li>`).join("")}</ol>` : "<p>Recovery day</p>"}
    ${!reviewWeek && items.length < 3 ? `<label>Add to ${weekdays[i]}<select onchange="addToWeek(${i}, this.value)">
      <option value="">Choose exercise</option>${moves.map(([name], id) => items.includes(id) ? "" : `<option value="${id}">${name}</option>`).join("")}</select></label>` : ""}
  </section>`;
}

function weeklyEditor() {
  return `<button class="text-button" onclick="leavePlan()">← Cancel changes</button>
    ${heading(reviewWeek ? "Review your week" : "Edit your week", "Leave recovery days between exercise sessions. Each movement keeps its original dose.")}
    ${planMessage ? `<p class="warn" role="status">${planMessage}</p>` : ""}
    <div class="action-row editor-actions">${reviewWeek
      ? '<button onclick="reviewPlan(false)">Edit again</button><button class="primary" onclick="commitWeek()">Save this week</button>'
      : '<button onclick="editWeek(true)">Preview starter schedule</button><button class="primary" onclick="reviewPlan(true)">Preview changes</button>'}</div>
    <div class="weekly-editor">${weekOrder.map(editorDay).join("")}</div>`;
}

function updateEditor() {
  const position = window.scrollY;
  $("app").innerHTML = plan();
  window.scrollTo(0, position);
}

function addToWeek(i, value) {
  if (!value || !currentDay()) return;
  draftWeek[i].push(Number(value));
  updateEditor();
}

function moveInWeek(i, index, direction) {
  if (!currentDay()) return;
  const items = draftWeek[i];
  const [item] = items.splice(index, 1);
  if (direction) items.splice(index + direction, 0, item);
  updateEditor();
  const action = direction < 0 ? "up" : "down";
  const name = direction ? `Move ${moves[item][0]} ${action} on ${weekdays[i]}` :
    `Remove ${moves[items[Math.min(index, items.length - 1)]]?.[0]} from ${weekdays[i]}`;
  const target = document.querySelector?.(`button[aria-label="${name}"]:not(:disabled)`);
  (target || $("app")).focus?.({ preventScroll: true });
}

function commitWeek() {
  if (!currentDay() || !reviewWeek) return;
  if (hasAdjacentSessions(draftWeek)) {
    planMessage = "Leave a recovery day between each exercise day, including across the weekend.";
    go(1);
    return;
  }
  const reset = JSON.stringify(draftWeek) === JSON.stringify(defaultWeek);
  if (!saveWeek(reset ? null : draftWeek)) {
    planMessage = "The weekly plan couldn’t be saved. Try again, or reopen MoveWell if another window changed the plan.";
    go(1);
    return;
  }
  draftWeek = null;
  reviewWeek = false;
  planMessage = "Weekly plan saved.";
  go(1);
}

function libraryCards() {
  const items = moves.map((_, id) => id).filter((id) =>
    ["area", "equipment", "position"].every((key) => !filters[key] || movementDetails[id][key] === filters[key]) &&
    (!filters.sides || (perSide(id) ? "Left & right tracked" : "Reps tracked together") === filters.sides));
  if (!items.length) return "<p>No exercises match these filters.</p>";
  const areas = unique(items.map((id) => movementDetails[id].area));
  return `<p class="results-count">${items.length} ${items.length === 1 ? "exercise" : "exercises"}</p>
    ${areas.map((area) => `<section class="library-region"><h2>${area}</h2>
      <div class="library-grid">${items.filter((id) => movementDetails[id].area === area).map((id) => card(id, 1)).join("")}</div>
    </section>`).join("")}`;
}

function libraryFilter(key, title, options) {
  return `<label>${title}<select onchange="filterLibrary('${key}', this.value)"><option value="">All</option>
    ${options.map((value) => `<option ${filters[key] === value ? "selected" : ""}>${value}</option>`).join("")}</select></label>`;
}

function filterLibrary(key, value) {
  filters[key] = value;
  $("library-results").innerHTML = libraryCards();
}

function library() {
  return `${heading("Exercise library", "Find a movement by body area, equipment or position.")}
    <div class="filter-grid panel">
      ${libraryFilter("area", "Body area", unique(movementDetails.map((item) => item.area)))}
      ${libraryFilter("equipment", "Equipment", unique(movementDetails.map((item) => item.equipment)))}
      ${libraryFilter("position", "Position", unique(movementDetails.map((item) => item.position)))}
      ${libraryFilter("sides", "Side tracking", ["Left & right tracked", "Reps tracked together"])}
    </div>
    <div id="library-results" aria-live="polite">${libraryCards()}</div>
    <section class="panel shoulder-card"><div><h2>Shoulder assessment</h2><p>Review precautions and what to discuss with your clinician.</p></div>
      <button onclick="go(3)">Open guide →</button></section>${safety}`;
}
