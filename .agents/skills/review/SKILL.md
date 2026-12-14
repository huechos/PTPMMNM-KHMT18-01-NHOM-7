---
name: review
description: >-
  Review changes in this group project for correctness, requirement coverage,
  and regressions. Use when asked to review a diff, pull request, or proposed
  implementation.
---

# Code review

Review the changed code against the request, nearby implementation, and documented
requirements. Report actionable defects first, with file and line references.
Do not treat assumptions as confirmed behavior or include unrelated style
preferences as findings.

## Review checklist

- Trace the affected user flow end to end: submission, classification, queue,
  reviewer decision, persistence, and history where applicable.
- Check that a classification-service failure or timeout does not lose a saved
  comment or silently publish it; verify retries do not create duplicates.
- Check that only comments intended for publication are shown to ordinary users
  and that hide/restore actions keep the displayed state in sync.
- Verify decision history includes the reviewer, time, reason, and before/after
  state when those features are changed.
- When both PHP and Python implementations exist, compare their request/response
  contract, validation, status values, and error handling.
- Check user-controlled content is rendered as text and inputs are validated on
  the server, not only in the browser.
- Check keyboard access, responsive layout, and clear loading/error/empty states
  for UI changes.
- Compare README setup/run instructions with files and commands actually present.
- Confirm test claims against executed commands; do not assume an automated test
  suite exists.

## Reporting

For each finding, explain impact and triggering conditions, and identify the
affected file and line. If no actionable findings are found, say so and list
important validation that was not run. Do not edit files unless implementation
is requested.
