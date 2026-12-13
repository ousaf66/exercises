const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekOrder = [1, 2, 3, 4, 5, 6, 0];
const filters = { area: "", equipment: "", position: "", sides: "" };
let draftWeek = null;
let reviewWeek = false;
let planMessage = "";

function plan() {
  const week = customWeek || defaultWeek;
  if (draftWeek) return weeklyEditor();
  if (previewDay !== null) return dayPage(previewDay);
  const weekday = new Date().getDay();
  return `${heading("Your plan", "Tap a day to see its exercises. Tick them off on the day.")}
    ${planMessage || weekReadError ? `<p role="status">${planMessage || "Your custom week could not be read. The starter schedule is displayed."}</p>` : ""}
    ${transition ? `<div class="transition" role="status">${transition}</div>` : ""}
    <section class="panel"><div class="section-heading"><h2>Weekly schedule</h2>
      <button class="text-button" onclick="editWeek()">Edit week</button></div>
      ${weekOrder.map((i) => `<button class="week-row${i === weekday ? " is-today" : ""}" onclick="openDay(${i})">
        <span class="week-day"><b>${weekdays[i]}${i === weekday ? " · Today" : ""}</b><span>${dayPlan(dayItems(i))}</span></span>
        <span class="chevron" aria-hidden="true">›</span></button>`).join("")}
    </section>`;
}

// Plan pages: a day of the week opens its own page listing its exercises,
// in the order you do them, with a tick for today and an arrow to each demo.
function planPage(title, subtitle, items, tickFor, footer) {
  return `<button class="text-button" onclick="leavePlanPage()">← Back to plan</button>
    ${heading(title, subtitle)}
    ${transition ? `<div class="transition" role="status">${transition}</div>` : ""}
    ${shoulderReviewText(items)}
    <div class="plan-page">${items.length ? exerciseList(items, { source: 2, tickFor }) : '<p class="panel">A day without scheduled exercises. Rest and recover.</p>'}</div>
    ${footer}`;
}
// Today's row follows what Today shows; other days follow the week.
const dayItems = (i) => (i === new Date().getDay() ? todaySelection().moves : (customWeek || defaultWeek)[i]);
function dayPage(i) {
  const items = dayItems(i);
  const isToday = i === new Date().getDay();
  const done = items.filter(complete).length;
  const pairedPreview = !isToday && isPairedGym(items);
  return planPage(`${weekdays[i]}${isToday ? " · Today" : ""}`, items.length ? `${dayPlan(items)}${isToday ? ` · ${done} / ${items.length} done` : pairedPreview ? " · Sets count toward today" : ""}` : "Recovery",
    items, (m) => (isToday ? `tickMove(${m})` : null), isToday || pairedPreview || !items.length ? "" : '<p class="quiet plan-use">You can tick these off on the day.</p>');
}
let previewDay = null;
function openDay(i) {
  previewDay = i;
  draftWeek = null;
  transition = null;
  go(1);
}
function leavePlanPage() {
  previewDay = null;
  transition = null;
  go(1);
}

// A day reads as its kind and body areas, e.g. "Gym: Chest + Triceps · 6 exercises"; open it to see each exercise.
function dayPlan(items) {
  if (!items.length) return "Recovery";
  const kind = items.every((id) => moves[id].gym) ? "Gym" : items.some((id) => moves[id].gym) ? "Mixed" : "Rehab";
  return `${kind}: ${unique(items.map((id) => moves[id].area)).join(" + ")} · ${items.length} ${items.length === 1 ? "exercise" : "exercises"}`;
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
    ${items.length ? `<ol class="edit-list">${items.map((id, index) => `<li><b>${moves[id].name}</b>
      ${reviewWeek ? "" : `<div class="edit-controls">
        <button aria-label="Move ${moves[id].name} up on ${weekdays[i]}" onclick="moveInWeek(${i},${index},-1)" ${index === 0 ? "disabled" : ""}>↑</button>
        <button aria-label="Move ${moves[id].name} down on ${weekdays[i]}" onclick="moveInWeek(${i},${index},1)" ${index === items.length - 1 ? "disabled" : ""}>↓</button>
        <button aria-label="Remove ${moves[id].name} from ${weekdays[i]}" onclick="moveInWeek(${i},${index},0)">×</button>
      </div>`}</li>`).join("")}</ol>` : "<p>Recovery day</p>"}
    ${!reviewWeek && items.length < maxDayMoves ? `<label>Add to ${weekdays[i]}<select onchange="addToWeek(${i}, this.value)">
      <option value="">Choose exercise</option>${[["Rehab", false], ["Gym", true]].map(([title, gym]) => `<optgroup label="${title}">${moves.map((move, id) =>
        items.includes(id) || Boolean(move.gym) !== gym ? "" : `<option value="${id}">${gym ? `${move.area}: ` : ""}${move.name}</option>`).join("")}</optgroup>`).join("")}</select></label>` : ""}
  </section>`;
}

function weeklyEditor() {
  return `<button class="text-button" onclick="leavePlan()">← Cancel changes</button>
    ${heading(reviewWeek ? "Review your week" : "Edit your week", "Keep at least two recovery days each week. Up to six movements a day. Each movement keeps its original dose.")}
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
  const name = direction ? `Move ${moves[item].name} ${action} on ${weekdays[i]}` :
    `Remove ${moves[items[Math.min(index, items.length - 1)]]?.name} from ${weekdays[i]}`;
  const target = document.querySelector?.(`button[aria-label="${name}"]:not(:disabled)`);
  (target || $("app")).focus?.({ preventScroll: true });
}

function commitWeek() {
  if (!currentDay() || !reviewWeek) return;
  if (needsRecovery(draftWeek)) {
    planMessage = "Keep at least two recovery days each week.";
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

// The rehab programme and the gym library are listed separately; search covers the rehab exercises.
const rehabIds = () => moves.map((_, id) => id).filter((id) => !moves[id].gym);
let libraryMode = "rehab";

function libraryCards() {
  const items = rehabIds().filter((id) =>
    ["area", "equipment", "position"].every((key) => !filters[key] || moves[id][key] === filters[key]) &&
    (!filters.sides || (perSide(id) ? "Left & right tracked" : "Reps tracked together") === filters.sides));
  if (!items.length) return "<p>No exercises match these filters.</p>";
  const areas = unique(items.map((id) => moves[id].area));
  return `<p class="results-count">${items.length} ${items.length === 1 ? "exercise" : "exercises"}</p>
    ${areas.map((area) => `<section class="library-region"><h2>${area}</h2>
      <div class="library-grid">${items.filter((id) => moves[id].area === area).map((id) => card(id, 1)).join("")}</div>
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

let libraryArea = null;
const shoulderGuide = `<section class="panel shoulder-card"><div><h2>Shoulder assessment</h2><p>Review precautions and what to discuss with your clinician.</p></div>
  <button onclick="go(3)">Open guide →</button></section>`;

function openArea(area) {
  if (!currentDay()) return;
  libraryArea = area;
  go(5);
}

function setLibraryMode(mode) {
  libraryMode = mode;
  libraryArea = null;
  go(5);
}

function categoryCard({ area, blurb }) {
  const items = moves.map((_, id) => id).filter((id) => moves[id].area === area);
  return `<button class="category" onclick="openArea('${area}')">
    <span class="category-art">${thumb(items[0])}</span>
    <span class="category-text"><strong>${area}</strong><small>${items.length} ${items.length === 1 ? "exercise" : "exercises"}</small>
      <span>${blurb}</span></span><span class="chevron" aria-hidden="true">›</span>
  </button>`;
}

function exerciseRow(id) {
  const move = moves[id];
  return `<button class="exercise exercise-large" data-exercise="${id}" onclick="openMove(${id},1)">
    <span class="thumbnail">${thumb(id)}</span>
    <span class="exercise-description"><strong>${move.name}</strong>
      <small>${move.dose} · ${move.equipment} · ${move.position}</small>
      <span class="exercise-why">${move.why}</span>
      ${complete(id) ? '<small class="exercise-status">Completed today</small>' : ""}
    </span><span class="chevron" aria-hidden="true">›</span>
  </button>`;
}

function categoryPage(area) {
  const category = [...categories, ...gymCategories].find((item) => item.area === area);
  const items = moves.map((_, id) => id).filter((id) => moves[id].area === area);
  const gymArea = items.some((id) => moves[id].gym);
  if (gymArea) {
    return `<button class="text-button" onclick="openArea(null)">← Gym exercises</button>
      ${heading(area, category?.blurb || "")}
      <div class="exercise-list">${items.map(exerciseRow).join("")}</div>`;
  }
  return `<button class="text-button" onclick="openArea(null)">← All exercises</button>
    ${heading(area, category?.blurb || "")}
    <div class="exercise-list">${items.map(exerciseRow).join("")}</div>
    ${area === "Shoulder stability" ? shoulderGuide : ""}`;
}

function librarySwitch() {
  return `<div class="library-switch" role="group" aria-label="Exercise library">
    ${[["rehab", "Rehab"], ["gym", "Gym"]].map(([mode, title]) => `<button ${libraryMode === mode ? 'class="on" aria-pressed="true"' : 'aria-pressed="false"'} onclick="setLibraryMode('${mode}')">${title}</button>`).join("")}
  </div>`;
}

function library() {
  if (libraryArea && libraryArea !== "all") return categoryPage(libraryArea);
  if (libraryArea === null && libraryMode === "gym") {
    return `${heading("Gym exercises", "Common gym exercises by muscle group, each with a 3D demo and full instructions.")}
      ${librarySwitch()}
      <div class="category-grid">${gymCategories.map(categoryCard).join("")}</div>`;
  }
  if (libraryArea === null) {
    return `${heading("Exercises", "Choose an area to see each exercise with an animation and full instructions.")}
      ${librarySwitch()}
      <div class="category-grid">${categories.map(categoryCard).join("")}</div>
      <button class="text-button browse-all" onclick="openArea('all')">Search all ${rehabIds().length} exercises by equipment or position →</button>
      `;
  }
  return `<button class="text-button" onclick="openArea(null)">← All exercises</button>
    ${heading("All exercises", "Find a movement by body area, equipment or position.")}
    <div class="filter-grid panel">
      ${libraryFilter("area", "Body area", unique(rehabIds().map((id) => moves[id].area)))}
      ${libraryFilter("equipment", "Equipment", unique(rehabIds().map((id) => moves[id].equipment)))}
      ${libraryFilter("position", "Position", unique(rehabIds().map((id) => moves[id].position)))}
      ${libraryFilter("sides", "Side tracking", ["Left & right tracked", "Reps tracked together"])}
    </div>
    <div id="library-results" aria-live="polite">${libraryCards()}</div>
    ${shoulderGuide}`;
}
