---
name: moderation
description: >-
  Change or explain comment classification, filter settings, moderation states,
  and review actions in the LiveTube demo.
---

# Comment moderation

Read `docs/moderation/FILTER-DESIGN.md`, `demo/js/store.js`, and `demo/server.js` before
changing filtering behavior. Treat the design document as intent and verify
current behavior in both classifiers before editing.

## Classification contract

For non-owner comments, the intended first-match order is blocked user, link,
spam, then blocked words. Owner comments bypass classification. Use these states:

- `visible`: shown to viewers.
- `held`: retained for Studio review and not shown to viewers.
- `removed`: hidden from viewers; Studio may still show or restore it.

The API server classifies new comments using current settings. Do not trust a
browser-supplied moderation status as authoritative.

The separate PHP backend uses `pending`, `published`, and `hidden`; its
classifier label is stored separately from moderator status. The React
frontend's optional PHP mode maps those states to the Node demo's
`held`/`visible`/`removed` representation at the UI boundary. In PHP mode,
moderators can opt into Qwen: `safe` maps to `clean`, while `impolite` and
`insult` map to `offensive` and `hate` and remain pending for human review.

## Change checklist

- Keep the browser classifier in `demo/js/store.js` and server classifier in
  `demo/server.js` aligned when changing a rule. Compare normalization, matching
  boundaries, thresholds, order, reason, and resulting fields; current source
  contains differences, so verify rather than assuming parity.
- Preserve settings compatibility, existing saved JSON, and the local-storage
  fallback.
- Check current settings controls and supported actions before changing names,
  defaults, or action semantics.
- Keep Studio's pre-labelled sample comments clearly separate from classifier
  tests.
- Update `docs/moderation/FILTER-DESIGN.md` for intended behavior changes and verify the
  demo README does not claim behavior contradicted by the implementation.

## Validation

Test representative allowed and rejected cases in both browser and server
paths, including boundaries relevant to the changed rule. Run `node --check` on
changed JavaScript files. For UI changes, smoke-test the viewer and Studio. See
the `testing` skill for the project validation workflow.
