---
id: NOT-220
title: 'packages/app: formula shows 0 in the record panel'
status: needs-triage
assignee: []
created_date: '2026-11-27 20:11'
labels:
  - bug
dependencies: []
priority: low
ordinal: 184000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
RecordPanel.tsx renders CellDisplay without recordValues, so tryEvaluate gets {} and a formula like prop("Budget") * 2 shows 0 in the side panel while the table shows the right value. Found by NO-18 (record-panel row). packages/app-effectui computes it (2,400 for Budget 1,200).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A formula property shows the same value in the record panel as in the table
<!-- AC:END -->
