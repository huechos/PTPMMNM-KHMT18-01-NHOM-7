---
name: php-backend
description: >-
  Design and implement the LiveTube target PHP application, moderation API,
  persistence boundary, and JSON integration with the Python spam classifier.
---

# PHP backend

The target architecture uses PHP for posts, comments, moderation queues,
moderator decisions, history, and reusable web APIs. PHP sends comment content
to a Python spam-classification service over JSON. The existing runnable app in
`demo/` is still a separate Node.js demo; do not describe target PHP features as
implemented until corresponding source and tests exist.

## Before changing code

- Read `docs/architecture/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md` and
  `docs/team/PHAN-CONG-CONG-VIEC.md` for behavior and responsibilities.
- Inspect the current repository and determine whether PHP application files,
  Python service files, storage schema, and dependency manifests exist yet.
- Keep PHP as the system of record for final comment status and moderation
  history. Python classifies spam; it must not make or persist moderator
  decisions.
- Confirm the group-selected SQL database or file-storage format before
  adding persistence dependencies or setup instructions.

## Required behavior

- Reject empty comments server-side and bind every comment to the requested post.
- Persist a comment before calling Python so classifier failures do not lose it.
- Send and validate a documented JSON request/response contract; use a bounded
  timeout and surface service errors.
- On Python error or timeout, keep the comment pending, explain the state, and
  allow retry or manual review. Reuse an idempotency key so retry cannot create
  a duplicate comment.
- Keep classifier labels separate from publish/hidden moderation decisions.
- The optional Qwen provider returns `safe`, `impolite`, or `insult`; persist
  mapped `clean`, `offensive`, or `hate` labels without fabricating a score.
  Keep offensive/hate results pending for a moderator rather than auto-hiding.
- Keep Qwen calls server-side. The moderator chooses the provider and sensitivity
  through the protected PHP settings API; never trust a browser-supplied label.
- Record each moderation change with before/after state, moderator, timestamp,
  and reason. Only authorized reviewers may change decisions or inspect history.
- Publish the new state to the UI only after the persistence operation succeeds.
- Render user-supplied comment text as text, never as trusted HTML.

## Validation

- Add focused tests for empty input, correct post association, Python success,
  timeout/error fallback, idempotent retry, moderation history, and authorization.
- Test the demo only with its existing Node.js workflow; do not use demo success
  as evidence that the PHP target works.
- Update the relevant API/setup documentation when contracts or dependencies
  change, and report exactly which checks were run.
