# MoveWell

A local-first exercise companion for hypermobility and shoulder stability, with
19 illustrated, animated rehab movements (including gentle shoulder isometrics),
a separate gym library of 35 exercises with 3D demos, a weekly planner, and a
private symptom and activity journal. The app uses static HTML, CSS, and
JavaScript.

## Preview and test

Run `node server.mjs` or `pnpm dev` with Node 22+. Open
[MoveWell](http://127.0.0.1:4173). Run `node --test tests/*.test.mjs`
or `pnpm test` for the automated checks. There is no build step. The only
third-party code is three.js 0.187.0 (MIT), copied unchanged into
`public/src/three.module.js` and `public/src/three.core.js` from the npm package's
`build/` folder, so the 3D demos work offline.

See [INSTALL.txt](INSTALL.txt) for HTTPS hosting, iPhone installation, and
backup restoration. See [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for
milestone status and release verification.

## Project map

- `moves.js` holds every exercise's guidance, dose and tempo, plus the sessions and
  starter week. Exercise and session IDs are stored in journals: only append.
- `poses.js` draws each exercise as a jointed figure (`rigs`) and builds the
  looping demo timeline (`demoPhases`, `demoFrame`). These drawings are the
  fallback and the thumbnails.
- `figure3d.js` (a module) builds the 3D person from code, poses it per exercise
  (`EX`, all 19 rehab and 35 gym exercises, with gym equipment) over the same timeline, and draws it with WebGL.
  Phones without WebGL use the drawings.
- `app.js` renders Today, navigation, and the exercise player.
- `src/positions/` holds three stills per exercise (start, finish, finish from a second angle),
  rendered from the 3D model so the Key positions strip works offline. `clips.js` lists the
  second angle per exercise. Re-render them if you change a pose.
- `clips.js` lets you add your own video or photo to each exercise. It is stored only on the
  device (IndexedDB), plays offline and is not part of journal backups.
- `videos.js` lists one checked YouTube reference video per exercise (index = exercise ID),
  shown in the player as a Reference video card that opens YouTube.
- `planning.js` renders the library and weekly planner.
- `journal.js`, `progress.js`, and `storage.js` manage history, charts, and local persistence.
- `sw.js` precaches the static app. Increment the version when shipping an update.

The original journal key is `movewell1`. Keep private exports outside the
repository. Each browser origin has its own local data.
