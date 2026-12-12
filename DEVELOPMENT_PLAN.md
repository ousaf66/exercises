# MoveWell | Development handoff

## Start here

Work in the Exercises repository. The product is an iPhone-first exercise companion that also runs on a desktop. Someone should be able to open it, understand the next movement visually, log either side with one hand, pause, and return without losing progress. Keep it usable offline and private by default.

Read README.md, INSTALL.txt and the working diff. Run `git status --short`, `git diff` and `node --test tests/*.test.mjs`. Preserve all working changes. Start with milestone 1 and implement it through testing. Do not stop at a proposal. Update the checklist as you verify each item. Keep unrelated projects untouched.

## Baseline at handoff

The current version is a static PWA written in HTML, CSS and browser JavaScript. The server uses Node built-ins. No dependencies or build step are needed. Run `node server.mjs` or `pnpm dev` and visit http://127.0.0.1:4173. The server is loopback only. Use `pnpm test` or the Node command above.

Six tests passed. Four tracked files had uncommitted work at handoff. Keep the guided steps, independent counters, incomplete-session history and cache updates in public/src/app.js, public/src/progress.js, public/sw.js and tests/app.test.mjs. The tests use a simulated DOM. They do not demonstrate that Safari, layout, timers or offline installation work.

| File | Responsibility |
| --- | --- |
| public/index.html, public/src/style.css | App shell, responsive layout, Today / Plan / Journal / Guide navigation |
| public/src/moves.js | Six exercises, three sessions, weekly schedule |
| public/src/poses.js | Two SVG illustrations per movement |
| public/src/app.js | Screen rendering, step navigation, timers, local state, journal and export |
| public/src/progress.js | Seven-day activity chart |
| public/sw.js, public/app.webmanifest | Static caching and installation |
| server.mjs | Development server with a path and file-type allowlist |

Exercise IDs are array positions. Preserve 0 chair rise, 1 seated heel lift, 2 standing side lift, 3 supported elbow bend, 4 forearm turn and 5 seated knee extension. IDs 2–5 use left and right counts. Monday uses 0/1/2, Wednesday 3/4/5 and Friday 1/0/5. Other days default to recovery. Choosing another session currently changes today's selection.

## Product boundaries

- Keep personal information, reports, account details, photos and real journal entries out of source, tests and published assets. Use synthetic examples. No analytics or external data calls.
- Keep the current shoulder precautions visible. The shoulder section is assessment and symptom tracking only. Do not add loaded shoulder exercises, boxing, demonstrations of instability, automatic clearance or instructions for reducing a dislocation.
- Support comfortable movement and control of elbows, knees, hips, feet and ankles. Never infer a diagnosis, force symmetrical joint angles, promise anatomical correction or assume leg-length discrepancy. Keep the existing doses and stop cues. Exercise additions and progression rules need separate clinical review.
- Allow stopping at any step. Preserve partial activity without treating it as completion. Do not reward training through symptoms or increase difficulty based on streaks.

## Milestone 1 — Ship a usable guided workout

- [x] **Today.** Keep a single primary action. Show today's session, completion fraction, and the next or unfinished movement. A recovery day should offer a check-in and a way to browse the plan. Completed sessions should offer a journal entry. Separate previewing a routine from changing today's selection.
- [x] **Player.** Build the first working example with chair rise, then cover all six movements. Use a large illustration synchronized with Set up, Move and Return. Render the start pose, end pose and start pose respectively. Offer manual stepping and optional slow replay with pause and restart. Start paused. Use static poses when reduced motion is enabled. Never increment reps from playback. Keep grounded feet and support surfaces consistent. If a motion cannot be depicted accurately, keep labeled stills.
- [x] **One-handed controls.** Display both counts for bilateral moves, with separate labeled plus and minus buttons. Show current and target values without requiring a target to mark the exercise done. Preserve the existing 45-second rest timer and add reset. Keep Back, Skip and Mark done distinct. Let the user explicitly start the next movement. Avoid advancing a paused user automatically.
- [x] **Resume.** Save the last session, movement ID, step and counts immediately. Restore a paused state on reload. A skipped exercise remains incomplete and can be revisited. Undo keeps recorded counts. Stop all timers on exit. When the local date rolls over, preserve yesterday's entries and offer today's selection without silently assigning yesterday's reps to it.
- [x] **Mobile design.** Retain the deep green, warm ivory and lime palette. Prioritize the illustration and next action over decorative panels. Use legible type, 44px touch targets, visible focus, accessible names, a text alternative for each pose and safe-area spacing above fixed navigation. Check widths 320, 390, 430 and 768px, desktop and large text.

Example acceptance run: choose Arms & knees, open Supported elbow bend, advance to Move, log two left and one right, reload, and verify the same step and counts. Skip and verify the journal shows partial activity. Return, mark done and undo. Verify counts remain 2/1. Run rest, pause, switch screens, then check that no timer is still updating a removed element.

## Milestone 2 — Reliable journal and progress

- [x] Keep today's pain, instability, next-morning response and notes. Distinguish an unanswered field from zero. Preserve existing urgent guidance. Show weekly and monthly summaries with completed and partial activities separated. Count each completed exercise ID once per date.
- [x] Preserve the localStorage key movewell1. Existing records are keyed by local YYYY-MM-DD with done, counts, session, pain, slip, after, note and logged fields. Some are optional. Keep old exports readable. Use stable IDs if you replace positional arrays. Add schema and migration tests before changing persistence.
- [x] Validate stored values on load. Handle unavailable, corrupt or full storage without silently overwriting it. Only announce a successful save when it worked. Escape user text in every view. Keep JSON export and add validated import with preview, duplicate handling and explicit approval before replacing records.
- [x] Add journal filters, an accessible text equivalent for charts and a private, user-initiated progress summary for clinical review. Do not interpret charts as diagnoses.

## Milestone 3 — Personalization and exercise library

- [x] Add filters for body area, equipment, seated/standing and unilateral/bilateral movements. Keep the shoulder assessment guide easy to find. Include typical mistakes, setup, support needs, cues and a clear stop action.
- [x] Let users select days and reorder reviewed movements. Preview changes before saving. Preserve recovery days and the original schedule as a reset option. No automatic load changes.
- [x] Consider a clinician-reviewed exercise editor and optional 3D demonstrations later. Defer camera analysis, accounts, sync and a framework migration until there is a clear need and explicit approval.

## Milestone 4 — Offline and release checks

- [x] Add every required local asset to the service worker, bump the cache version and verify updates preserve journal data. If adding nested assets or new types, update server.mjs and its allowlist. Do not cache exports or sensitive content.
- [x] Run the Node suite plus browser checks for all six exercises, keyboard use, reduced motion, timer cleanup, date rollover, storage failures and navigation. Test an online first load, offline reload and an upgrade from the previous cache. Record untested devices honestly.
- [x] Verify HTTPS static hosting of `public/` only against a local test server. Do not publish or add services without approval.
- [ ] On a physical iPhone, test Safari → Share → Add to Home Screen → Open as Web App. Launch online once, then check airplane mode and reopening. Keep backups because device storage may be cleared.

## Finish each working session

Run tests and `git diff --check`. Review the diff, report the specific files changed, tests run, remaining risks and how to preview. Update this plan so a future session can resume from the first incomplete item. Do not reset existing work or push to a remote without instruction.

## Verification log

### December 12, 2026

- **Guided workout.** The six original exercise IDs, doses, cues and shoulder precautions remain. The player opens paused and reloads at the saved step. Chair rise, seated heel lift, standing side lift, supported elbow bend and seated knee extension have slow illustrated transitions. Forearm turn uses labeled stills for the two positions. Reduced motion uses stills throughout. The illustrated movements are schematic and await clinical review.
- **Journal and progress.** The original journal key and dated export format are preserved. Counts, completion, skipped activity, symptoms and notes are stored locally. Import validates before showing a preview and requires confirmation. JSON backup and restore cover journal records and saved steps. The custom weekly schedule is stored separately.
- **Library and planner.** The library groups the six movements by body region and filters by region, equipment, position and side tracking. Daily session previews leave Today untouched until applied. Custom weeks support rearranging up to three existing movements on a day, with recovery days between sessions. The original schedule can be restored. Camera tracking, 3D and the exercise editor remain deferred.
- **Browser and storage.** All 11 Node tests passed. Verified the handoff's v3 cache update to v4 with existing rep counts intact. Chrome passed local HTTPS installability checks and online-to-offline reload. Exercised keyboard stepping, reduced motion, replay pause/restart, independent side counts, reload, skip/undo, rest completion and cleanup, local midnight rollover, storage denial/quota failures, and recovery from corrupt storage. Also tested check-in, filters, weekly/monthly chart data, backup preview and duplicate handling, summary download and weekly plan save/reset.
- **Visual checks.** Reviewed Chrome screenshots at 390px mobile and 1440px desktop. Checked layout and button sizes at 320, 390, 430, 768 and 1440px, plus 200% text at 320px. Also inspected the iPhone-sized WebKit player and verified touch controls, all six demonstrations, paused reload and offline journal access in that emulation.
- **Release still open.** Install and launch from a physical iPhone over an authorized HTTPS deployment, then check airplane-mode reopen and journal continuity. Hosting and installation instructions are in INSTALL.txt. The app has only been served locally.

### December 13, 2026

- **Resume check.** All 16 Node tests passed (backup, plan restore and partial-failure tests were added after the December 12 entry). `git diff --check` is clean. The cache is now `movewell-v5` and lists all 13 local assets, including storage.js, planning.js, journal.js and icon-192.png. Each asset returned 200 with the correct content type from the local server.
- **Next step.** Only the physical iPhone item remains. It needs an HTTPS host approved by the owner. Nothing has been published.
