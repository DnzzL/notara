---
id: NOT-236
title: 'effect-ui: an empty table prints a Calculate footer row packages/app does not'
status: needs-triage
assignee: []
created_date: '2026-11-30 02:05'
labels:
  - bug
dependencies: []
priority: low
ordinal: 199000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A database with no record: packages/app's table footer shows only RECORDS/FIELDS, the port adds a « Calculate | Calculate » row above it (page-menu-lab / page-loose-db rows of NO-30 with an empty database: ~0.5 % frame diff). Seen while seeding; the NO-30 seed now has a record in each database so its rows measure the menu only.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An empty table's footer matches packages/app's
<!-- AC:END -->
