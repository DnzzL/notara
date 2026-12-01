---
id: NOT-235
title: >-
  packages/app: an orphan database's handle click leaves it in the drag state
  (shadow, scale 1.012)
status: needs-triage
assignee: []
created_date: '2026-11-30 02:05'
labels:
  - bug
dependencies: []
priority: low
ordinal: 198000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
BlockEditor.tsx, orphanDatabases.map: SortableBlock gets onDragStart but not onDragAbort (the inline-database and block rows pass it). A click on the handle (mousedown, mouseup under 8px) therefore keeps isDragging, so the table stays lifted (shadow, scale) while its menu is open. Seen shooting NO-30 (dbmenu-loose, 0.29 % frame diff). The port keeps it flat.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Clicking a loose database's handle does not leave it lifted
<!-- AC:END -->
