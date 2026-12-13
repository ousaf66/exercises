const key = "movewell1";
const planKey = "movewell-week";
const day = (d = new Date()) => [
  d.getFullYear(),
  String(d.getMonth() + 1).padStart(2, "0"),
  String(d.getDate()).padStart(2, "0"),
].join("-");

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const validMove = (id) => Number.isInteger(id) && id >= 0 && id < moves.length;
const unique = (items) => [...new Set(items)];
const maxDayMoves = 6;
const validSession = (id) => id === -1 || id === 3 || Boolean(sessions[id]);
const validList = (items) => Array.isArray(items) && items.every(validMove);
const symptomOptions = {
  pain: Array.from({ length: 11 }, (_, i) => String(i)),
  slip: ["Stable", "Felt unstable", "Slipped partly out", "Dislocated"],
  after: ["Same", "Better", "Worse", "First session"],
};

function validateJournal(raw) {
  if (!isObject(raw)) throw Error("Expected journal records by date.");
  const clean = {};
  for (const [stamp, entry] of Object.entries(raw)) {
    const date = new Date(stamp + "T12:00:00");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(stamp) || day(date) !== stamp ||
        !isObject(entry) || !validList(entry.done ?? [])) {
      throw Error("Invalid journal date or exercise list.");
    }
    const record = { done: unique(entry.done ?? []) };
    if ("pairSets" in entry) {
      if (!isObject(entry.pairSets)) throw Error("Invalid pair sets.");
      record.pairSets = {};
      for (const [pair, sets] of Object.entries(entry.pairSets)) {
        const ids = pair.split("-").map(Number);
        if (ids.length !== 2 || ids.join("-") !== pair || ids[0] === ids[1] ||
            !ids.every(id => validMove(id) && moves[id].gym) || ![1, 2].includes(sets)) {
          throw Error("Invalid pair sets.");
        }
        record.pairSets[pair] = sets;
      }
    }
    if ("counts" in entry) {
      if (!isObject(entry.counts)) throw Error("Invalid repetition counts.");
      record.counts = {};
      for (const [id, counts] of Object.entries(entry.counts)) {
        if (!validMove(Number(id)) || String(Number(id)) !== id ||
            !Array.isArray(counts) || counts.length !== 2 ||
            !counts.every((n) => Number.isSafeInteger(n) && n >= 0)) {
          throw Error("Invalid repetition counts.");
        }
        record.counts[id] = counts;
      }
    }
    if ("session" in entry) {
      if (!validSession(entry.session)) throw Error("Invalid session.");
      record.session = entry.session;
    }
    if ("routine" in entry) {
      if (!validList(entry.routine) || entry.routine.length > maxDayMoves) throw Error("Invalid routine.");
      record.routine = unique(entry.routine);
    }
    if (record.session === 3 && !record.routine?.length) throw Error("Missing custom routine.");
    if ("skipped" in entry) {
      if (!validList(entry.skipped)) throw Error("Invalid skipped movements.");
      record.skipped = unique(entry.skipped).filter((id) => !record.done.includes(id));
    }
    if ("resume" in entry) {
      const resume = entry.resume;
      if (!isObject(resume) || !validMove(resume.id) || ![0, 1, 2].includes(resume.step)) {
        throw Error("Invalid saved exercise step.");
      }
      record.resume = { id: resume.id, step: resume.step };
      if ("fromLibrary" in resume) {
        if (typeof resume.fromLibrary !== "boolean") throw Error("Invalid exercise source.");
        record.resume.fromLibrary = resume.fromLibrary;
      }
    }
    for (const [field, options] of Object.entries(symptomOptions)) {
      if (!(field in entry)) continue;
      const value = entry[field] == null ? "" : String(entry[field]);
      if (["", "—", "Choose…"].includes(value)) record[field] = "";
      else if (options.includes(value)) record[field] = value;
      else throw Error("Invalid symptom value.");
    }
    if ("note" in entry) {
      if (typeof entry.note !== "string" || entry.note.length > 800) throw Error("Invalid note.");
      record.note = entry.note;
    }
    if ("logged" in entry) {
      if (typeof entry.logged !== "boolean") throw Error("Invalid check-in.");
      record.logged = entry.logged;
    }
    clean[stamp] = record;
  }
  return clean;
}

let dayData = {};
let storedJournal = null;
let journalReadError = false;
let storageNotice = "";
try {
  storedJournal = localStorage.getItem(key);
  if (storedJournal !== null && storedJournal !== undefined) {
    dayData = validateJournal(JSON.parse(storedJournal));
  }
} catch {
  journalReadError = true;
  storageNotice = "MoveWell couldn’t read saved history. The original data is protected. Export any new activity before closing.";
}

function saveJournal(next = dayData, restore = false) {
  try {
    if (journalReadError && !restore) return false;
    if (localStorage.getItem(key) !== storedJournal) {
      storageNotice = "History changed in another window. Export this window’s activity before reopening MoveWell.";
      return false;
    }
    const serialized = JSON.stringify(next);
    localStorage.setItem(key, serialized);
    storedJournal = serialized;
    dayData = next;
    journalReadError = false;
    storageNotice = "";
    return true;
  } catch {
    storageNotice = "Changes couldn’t be saved on this device. Export your journal before closing.";
    return false;
  }
}

const defaultWeek = schedule.map((id) => [...(sessions[id] || [])]);
// Older saved weeks (one exercise day at a time, up to three moves) remain valid.
const needsRecovery = (week) => week.filter((items) => !items.length).length < 2;

function validateWeek(week) {
  if (!Array.isArray(week) || week.length !== 7 ||
      !week.every((items) => validList(items) && items.length <= maxDayMoves && unique(items).length === items.length) ||
      needsRecovery(week)) {
    throw Error("Invalid weekly plan.");
  }
  return week;
}

let customWeek = null;
let storedWeek = null;
let weekReadError = false;
try {
  storedWeek = localStorage.getItem(planKey);
  if (storedWeek !== null) customWeek = validateWeek(JSON.parse(storedWeek));
} catch {
  weekReadError = true;
}

function saveWeek(week) {
  try {
    if (localStorage.getItem(planKey) !== storedWeek) return false;
    const serialized = week === null ? null : JSON.stringify(validateWeek(week));
    if (serialized === null) localStorage.removeItem(planKey);
    else localStorage.setItem(planKey, serialized);
    storedWeek = serialized;
    customWeek = week;
    weekReadError = false;
    return true;
  } catch {
    return false;
  }
}

function parseBackup(raw) {
  if (!isObject(raw) || !Object.hasOwn(raw, "format")) {
    return { journal: validateJournal(raw) };
  }
  if (raw.format !== "MoveWell" || raw.version !== 1) throw Error("Unsupported backup version.");
  const backup = { journal: validateJournal(raw.journal) };
  if (Object.hasOwn(raw, "weeklyPlan")) {
    backup.weeklyPlan = raw.weeklyPlan === null ? null : validateWeek(raw.weeklyPlan);
  }
  return backup;
}
