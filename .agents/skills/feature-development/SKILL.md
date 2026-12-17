---
name: feature-development
description: >-
  Implement and maintain LiveTube features across the Node.js demo, React/Vite
  frontend, shared browser state, and PHP API integration.
---

# Feature development

Start by tracing the requested user flow and reading the affected files. This
repository contains a plain HTML/JavaScript Node.js demo and a separate
React/Vite frontend. Preserve the boundary between them unless the task asks to
integrate them; avoid adding dependencies for a localized change.

## Project boundaries

- `demo/index.html` and `demo/js/viewer.js` implement the viewer.
- `demo/studio.html` and `demo/js/studio.js` implement the channel Studio.
- `demo/js/dom.js` contains shared DOM and formatting helpers.
- `demo/js/store.js` exposes the shared `LiveTube.store` API, local-storage
  fallback, and HTTP/SSE synchronization.
- `demo/server.js` validates actions, persists state, and broadcasts updates.
- `frontend/src/state/AppContext.jsx` owns React viewer/moderation application
  state; `phpApi.js` adapts its primary stream to PHP REST in optional PHP mode.
- `frontend/vite.config.js` proxies `/php-api` to the PHP server and injects the
  moderator token only on the local Vite server.
- `php/public/index.php` routes the PHP API; `php/src/ModerationService.php`
  owns post/comment persistence and moderation behavior.
- `docs/moderation/FILTER-DESIGN.md` documents intended demo moderation behavior.

## Implementation checklist

- Use `LiveTube.store` for browser state changes; do not manipulate persisted
  state directly in page scripts.
- If an action changes shared state, handle and validate it on the server,
  persist it, advance the state version, and broadcast the updated state.
- Preserve file-based local-storage behavior as well as the server-backed flow.
- In React PHP mode, keep unsupported engagement/settings behavior local and
  clearly distinguish it from state persisted by the PHP API.
- Keep comment, settings, and stream data compatible with existing saved state.
- Render user-controlled text as text using existing safe DOM helpers or
  `textContent`; do not introduce unsafe HTML rendering.
- Preserve keyboard access, responsive layout, and clear feedback states.
- Update directly affected README/design documentation when intended behavior
  changes.

Before finishing, inspect the diff for unrelated edits and run the focused
checks described in the `testing` skill.
