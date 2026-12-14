---
name: security
description: >-
  Defensive security guidance for this group's comment-moderation project. Use
  when assessing or changing request validation, access controls, rendering,
  storage, model/API boundaries, or deployment guidance.
---

# Defensive security

Use this skill for authorized defensive work on this project. Inspect the
implemented code before drawing conclusions; distinguish the current Node.js
prototype from any future design.

## Trust boundaries

- Treat comments, names, post identifiers, settings, API requests, model output,
  and stored records as untrusted input.
- Validate important constraints at the server boundary, even if the browser
  performs the same checks.
- Render user-supplied content as text; do not interpret comments or names as
  HTML.
- Keep authorization decisions on the server. Hiding an admin link in the UI is
  not access control.
- Limit request size and processing time. Handle model-service errors explicitly
  and keep the comment available for human review.
- Use parameterized database queries and safe file handling if database or import
  code is introduced.
- Avoid logging full comments or personal data unless needed; define retention
  and access rules for moderation history and training data.

## Deployment and reporting

The current project is a classroom/demo application. Do not recommend public
deployment or sensitive-data processing without authentication, authorization,
HTTPS, backups, dependency maintenance, and an operational review.

When reporting a security issue, describe the affected trust boundary, practical
impact, and a safe remediation. Keep the assessment defensive and do not provide
instructions for exploiting third-party systems.
