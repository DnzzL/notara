---
id: NOT-216
title: View-reference block stays on Loading… in packages/app (local dev)
status: needs-triage
assignee: []
created_date: '2026-11-27 18:19'
labels:
  - bug
dependencies: []
priority: low
ordinal: 180000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in NO-16: a viewReference block pointing at Project Tracker > Tasks > Board shows 'Loading\u2026' forever in packages/app on a local server (no console error); app-effectui renders the board. The placeholders also read literally 'Loading\u2026', 'Link to page\u2026', 'Search people\u2026', 'Select a database\u2026' (JSX attribute/text escapes).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The block renders the saved view
- [ ] #2 Placeholders show an ellipsis, not \u2026
<!-- AC:END -->
