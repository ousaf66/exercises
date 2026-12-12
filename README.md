# MoveWell

A local-first exercise journal for mobile browsers. This is a standalone static app with no account, analytics, API or database server.

## Run locally
With Node 22+ and pnpm, run `pnpm dev` and open http://127.0.0.1:4173. Run `pnpm test` for the offline asset and app logic checks. No dependency installation is required.

## Project map
- public/index.html and src/style.css provide the layout.
- public/src/moves.js and poses.js define the sessions and paired SVG positions.
- public/src/app.js renders navigation, exercise details, rest timer and journal.
- public/src/progress.js provides the seven-day history and session rep counter.
- public/sw.js caches only the static app. Increment the version on release.
- INSTALL.txt explains HTTPS hosting and iPhone setup.

Keep exercise IDs (array positions) stable when extending the library. Journal data is specific to the browser origin. Private exports should stay outside the repo. The program is educational and does not diagnose conditions or clear anyone for exercise.
