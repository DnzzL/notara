---
id: NOT-217
title: 'packages/app: « Hide column » deletes the property'
status: needs-triage
assignee: []
created_date: '2026-11-27 18:39'
labels:
  - bug
dependencies: []
priority: medium
ordinal: 181000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found while porting the column menu (NO-17). In packages/app's table header menu (FieldComponents ColumnHeader), « Hide column » calls onDelete, i.e. deleteField: the property and its values are gone, not hidden. Repro: table > column ▼ > Hide column > the column is deleted (reload: still gone). The Effect UI port leaves the item out.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Hide column hides without deleting, or the item is removed
<!-- AC:END -->
