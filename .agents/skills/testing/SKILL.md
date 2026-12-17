---
name: testing
description: >-
  Plan and run focused checks for the LiveTube demo, including browser/server
  moderation paths, local mode, and real-time synchronization.
---

# Testing and validation

Choose checks that exercise the changed behavior. `demo/` has no automated test
script; `frontend/` has Node test, lint, and Vite build scripts. The PHP module
has dependency-free unit checks and MySQL integration checks. Do not add a test
framework without a project need.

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
- For React/Vite changes, run checks from `frontend/`: `npm test`,
  `npm run lint`, and `npm run build`. For PHP API mode, smoke-test the Vite
  `/php-api` proxy against a running PHP server.
- For PHP persistence changes, run `php tests/unit.php` and the integration
  checks from `php/` using a dedicated MySQL database ending in `_test`.

## Moderation checks

When a change touches classification, test representative accepted and rejected
comments through both `demo/js/store.js` and `demo/server.js`. Include affected
rule boundaries, rule order, status, flag, reason, and resulting comment fields.
Keep sample comments created for Studio demonstrations separate from classifier
tests.

The browser and server classifiers currently have implementation differences.
Compare their actual results for the changed rule; do not assume a browser-only
test proves server behavior or claim parity without checking both paths.

The PHP API's Python-classifier contract is separate from the Node demo's rule
classifier. The optional Qwen endpoint is a third contract: verify its three
labels, sensitivity forwarding, and pending-review behavior through the PHP
client/service path. Validate each through its own client/service path.

Do not treat a successful settings save or an HTTP 200 page load as proof that
classification or moderation behavior works. Report exactly which commands and
manual checks were run, and note anything not verified.
