---
id: NOT-219
title: 'Effect UI: database editing left after NOT-211'
status: needs-triage
assignee: []
created_date: '2026-11-27 18:40'
updated_date: '2026-11-27 20:55'
labels:
  - enhancement
dependencies: []
priority: low
ordinal: 183000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
NO-17 ported properties (add, rename, retype, duplicate, delete, edit options, edit formula), list editors, the record panel and opening a record's page. Still missing against packages/app: title column menu (rename, hide/show); row select/delete, column drag/resize; database rename from the toolbar name; saving or renaming a view.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Title column can be renamed and hidden
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-19: saving, renaming, deleting views and the default star are ported (ViewSwitcher.ts). Rest of this task still open.
<!-- SECTION:NOTES:END -->
