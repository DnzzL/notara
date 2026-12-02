---
id: NOT-243
title: >-
  Server: block type outside the Block literals fails response encoding →
  'Schema validation failed' Defect
status: needs-triage
assignee: []
created_date: '2026-12-02 01:20'
labels:
  - bug
dependencies: []
priority: low
ordinal: 206000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
listBlocks returns a Defect with a generic message when a block row has a type not in the Block schema literals (e.g. legacy_type); the page fails to load. Found while investigating NO-42.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An unknown block type does not fail the whole page
- [ ] #2 The failure, if kept, names the offending block type
<!-- AC:END -->
