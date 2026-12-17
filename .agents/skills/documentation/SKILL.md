---
name: documentation
description: >-
  Keep LiveTube project documentation accurate, useful for contributors, and
  consistent with the implemented demo and its open-source stack.
---

# Project documentation

Write for students joining the group: explain what exists, how to run it, what
is optional, and what remains a demo limitation. Check implementation and
package manifests before documenting behavior or dependencies.

## Documentation map

- Root `README.md`: project overview, open-source tools, setup, and quick start.
- `demo/README.MD`: server configuration, pages, persistence, and demo limits.
- `frontend/README.md`: React/Vite default Node mode and optional PHP API mode.
- `php/README.md`: PHP/MySQL setup, routes, classifier contract, and checks.
- `docs/README.md`: index for architecture, team, and moderation documents.
- `docs/moderation/FILTER-DESIGN.md`: intended rules and moderation states.
- `.agents/skills/README.md`: available task-specific skills.

## Checklist

- Keep commands copyable and run them from the stated working directory.
- Distinguish current implementation from planned design. PHP/MySQL and the
  React-to-PHP adapter exist; the Python/SWEN AI service remains separate.
- List only required dependencies; this demo currently has no npm dependencies
  or test script.
- Prefer open-source software when recommending contributor tools and identify
  optional tools as optional.
- State demo limitations accurately: sample video is static, and the app has no
  production authentication or HTTPS.
- Update documentation affected by behavior, setup, or dependency changes.
- For documentation-only changes, check links and commands when practical; do
  not claim application tests were run if they were not.
