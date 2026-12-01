---
id: NOT-232
title: >-
  packages/app: the view-reference block prints « Loading\u2026 » literally
  while it loads
status: needs-triage
assignee: []
created_date: '2026-11-29 20:15'
labels:
  - bug
dependencies: []
priority: low
ordinal: 196000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
components/blocks/view-reference-block.tsx:285 has `Loading\u2026` as JSX text, where the escape is not interpreted. Seen while shooting NO-29 (view-ref row, old app still loading at the shot). The port prints « Loading… ».
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The loading text of a view reference reads « Loading… »
<!-- AC:END -->
