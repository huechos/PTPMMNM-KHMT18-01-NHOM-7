---
name: feature-development
description: >-
  Implement and maintain LiveTube demo features across the viewer, Studio,
  shared browser store, and Node.js server.
---

# Feature development

Start by tracing the requested user flow and reading the affected files. The
current app is plain HTML, CSS, browser JavaScript, and a dependency-free
Node.js server; do not assume a framework or add dependencies for a localized
change.

## Project boundaries

- `demo/index.html` and `demo/js/viewer.js` implement the viewer.
- `demo/studio.html` and `demo/js/studio.js` implement the channel Studio.
- `demo/js/dom.js` contains shared DOM and formatting helpers.
- `demo/js/store.js` exposes the shared `LiveTube.store` API, local-storage
  fallback, and HTTP/SSE synchronization.
- `demo/server.js` validates actions, persists state, and broadcasts updates.
- `docs/FILTER-DESIGN.md` documents intended moderation behavior.

## Implementation checklist

- Use `LiveTube.store` for browser state changes; do not manipulate persisted
  state directly in page scripts.
- If an action changes shared state, handle and validate it on the server,
  persist it, advance the state version, and broadcast the updated state.
- Preserve file-based local-storage behavior as well as the server-backed flow.
- Keep comment, settings, and stream data compatible with existing saved state.
- Render user-controlled text as text using existing safe DOM helpers or
  `textContent`; do not introduce unsafe HTML rendering.
- Preserve keyboard access, responsive layout, and clear feedback states.
- Update directly affected README/design documentation when intended behavior
  changes.

Before finishing, inspect the diff for unrelated edits and run the focused
checks described in the `testing` skill.
