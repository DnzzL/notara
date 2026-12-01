---
id: NOT-233
title: 'Shared page: callout shows an unstyled « Change icon » button (read-only page)'
status: needs-triage
assignee: []
created_date: '2026-11-30 00:33'
labels:
  - bug
dependencies: []
priority: low
ordinal: 195000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ReadOnlyPage mounts the editor read-only through CalloutNode's React node view: a shared page shows a <button class=callout-icon title='Change icon'> that opens the emoji picker, and the callout box itself is unstyled (the CSS is scoped to .editor .ProseMirror, absent on /p/:token). The button's default chrome makes the callout 4 px taller than a plain span. Found by NO-28 visual-diff row share-gallery (0.26 % desktop, 0.93 % mobile vs the port, which renders the node's renderHTML span). Kept for parity in packages/app-effectui.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A shared page renders callouts without an interactive icon button
- [ ] #2 Callout box styled the same on /p/:token as in the editor
<!-- AC:END -->
