# MoveWell

A local-first exercise companion with six guided movements, a weekly planner,
and a private symptom and activity journal. The app uses static HTML, CSS, and
JavaScript.

## Preview and test

Run `node server.mjs` or `pnpm dev` with Node 22+. Open
[MoveWell](http://127.0.0.1:4173). Run `node --test tests/*.test.mjs`
or `pnpm test` for the automated checks. The app has no dependencies.

See [INSTALL.txt](INSTALL.txt) for HTTPS hosting, iPhone installation, and
backup restoration. See [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for
milestone status and release verification.

## Project map

- `moves.js` and `poses.js` define the existing movement cues and illustrations.
  Keep the six existing exercise IDs stable.
- `app.js` renders Today, navigation, and the exercise player.
- `planning.js` renders the library and weekly planner.
- `journal.js`, `progress.js`, and `storage.js` manage history, charts, and local persistence.
- `sw.js` precaches the static app. Increment the version when shipping an update.

The original journal key is `movewell1`. Keep private exports outside the
repository. Each browser origin has its own local data.
