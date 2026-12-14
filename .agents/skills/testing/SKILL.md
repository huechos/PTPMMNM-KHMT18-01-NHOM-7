---
name: testing
description: >-
  Plan and run focused checks for the LiveTube demo, including browser/server
  moderation paths, local mode, and real-time synchronization.
---

# Testing and validation

Choose checks that exercise the changed behavior. The current `demo/package.json`
has a `start` script but no automated test script or third-party test
dependencies; do not claim a test suite exists or add a framework without a
project need.

## Baseline checks

- Run `node --check` on each changed JavaScript file.
- For UI changes, run `npm start` from `demo/` and smoke-test both
  `http://localhost:3000` and `http://localhost:3000/studio.html`.
- For server-backed changes, check the relevant API flow and any validation or
  error state, not just that the page loads.
- For synchronization changes, use a second browser tab/client and verify that
  updates arrive through SSE.
- For persistence changes, restart the server and verify the intended saved
  state remains usable.
- If the app is opened directly as HTML, check the local-storage fallback when
  that path is affected.

## Moderation checks

When a change touches classification, test representative accepted and rejected
comments through both `demo/js/store.js` and `demo/server.js`. Include affected
rule boundaries, rule order, status, flag, reason, and resulting comment fields.
Keep sample comments created for Studio demonstrations separate from classifier
tests.

The browser and server classifiers currently have implementation differences.
Compare their actual results for the changed rule; do not assume a browser-only
test proves server behavior or claim parity without checking both paths.

Do not treat a successful settings save or an HTTP 200 page load as proof that
classification or moderation behavior works. Report exactly which commands and
manual checks were run, and note anything not verified.
