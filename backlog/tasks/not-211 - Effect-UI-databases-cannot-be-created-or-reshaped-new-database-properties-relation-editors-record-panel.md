---
id: NOT-211
title: >-
  Effect UI: databases cannot be created or reshaped (new database, properties,
  relation editors, record panel)
status: ready-for-human
assignee:
  - '@claude'
created_date: '2026-11-27 17:27'
updated_date: '2026-11-27 20:01'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 175000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by NO-15 browser QA. Listed as 'not done' in NOT-201 notes; recorded here with repro. In the Effect UI app: (1) no way to create a database (slash /database not ported); (2) table header has no + to add a property, no rename/type change; (3) relation, multiSelect, people cells are read-only (Tasks shows '1 linked'); (4) + New record adds an empty row at top but does not open the record panel the app opens; clicking a board card opens nothing; (5) saved views cannot be saved/renamed. Filters, sorts, cell edits of text/select, board drag between columns and mobile board work.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A database can be created from a page
- [x] #2 Properties can be added, renamed, retyped, deleted
- [x] #3 Relation, multiSelect and people cells are editable
- [x] #4 New record and card click open the record panel
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## NO-17 (Effect UI)
- AC1: /database comes from NO-16's slash menu (merged in effect-ui-rework); verified in the browser after rebase. NO-17 adds no second trigger.
- AC2: '+' popover (AddFieldPopover) and column ▼ menu (change type, sort, filter by, edit options with drag reorder, edit formula, duplicate, rename, delete). Label click cycles the sort.
- AC3: select, multiSelect, relation, people, page edit in a list (search, create option, toggle). People/page cells show chips.
- AC4: + New record and ↗ open the record panel; a record with a page shows 📄 and opens the page; the panel has Open page / Open as page. Mobile: pickers are bottom sheets, in the table and the panel.
- Not ported: 'Hide column' (deletes the property in packages/app: NOT-217); title column menu and the rest in NOT-219.
- Seams: DbApi createRecord returns the id; + createField/updateField/deleteField/openRecordAsPage; contents carries relationRecords; ViewState carries openRecordId.

## Known gaps
- not done: NOT-219 items.
- fragile: popovers rely on CSS anchor positioning, checked in Chromium only. GoToRecordPage reads the workspace slug from the address (/w/:slug).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Effect UI databases can be reshaped and edited like packages/app: '+' adds a property of any type, the column menu renames, retypes, duplicates, deletes; relation, multiSelect, people and page cells edit in a list; new records and ↗ open the record panel. Creation (/database) arrives with NO-16. Tests: DatabaseView.test.ts Scene/Play (191 green), tsc, biome, effect-tsgo.
<!-- SECTION:FINAL_SUMMARY:END -->
