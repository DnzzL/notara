---
id: NOT-215
title: Enter in the @ page-reference menu also splits the block
status: needs-triage
assignee: []
created_date: '2026-11-27 18:18'
labels:
  - bug
dependencies: []
priority: low
ordinal: 179000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in NO-16 browser comparison, same in packages/app and app-effectui (both use BlockNavigationExtension + PageReferenceExtension). Type @ at the start of a block, press Enter: the reference is inserted AND the block splits (the menu's document listener inserts, BlockNavigationExtension's Enter, priority 1000, splits).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Enter with the @ menu open inserts the reference and leaves the caret in the same block
<!-- AC:END -->
