---
id: NOT-201
title: 'Effect UI port: database views (docket NO-9)'
status: ready-for-agent
assignee:
  - '@claude'
created_date: '2026-11-27 11:33'
updated_date: '2026-11-27 12:07'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 167000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Port DatabaseView + components/db (table and board views, properties, relations, filters/sorts) to packages/app-effectui on Effect UI, pixel-faithful to packages/app. Base: effect-ui-rework.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Table view renders a seeded database (title, select, number, date, checkbox, multiSelect, relation cells) against a local server
- [x] #2 Board view renders the same database grouped by a select field
- [x] #3 Filters and sorts from the saved view apply, and can be added/removed in the toolbar
- [x] #4 Cells edit through the existing RPC client and the views refresh
- [x] #5 tsc and vitest green for packages/app-effectui
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Gaps (NO-9 slice):
- not done: calendar view (tab disabled), mobile layouts (MobileRuler, MobileBoard, MobileAgenda).
- not done: record panel / open record as page, row delete, row select and bulk actions.
- not done: row and column drag reorder, column resize, card reorder inside a column.
- not done: add / rename / delete / duplicate / change type of a field, options editor, formula editor.
- not done: editors for multiSelect, relation, people, page cells (displayed read-only); page and people cells show a count, not titles/names.
- not done: save / rename / create / delete saved views (working filters and sorts are local; dirty dot shown).
- not done: rename database, hide/show title column, board Fields picker and Add column tile, keyboard cell navigation, view-reference blocks.
- deviation: board + New creates the record in its column with an empty title (packages/app desktop prompts for a title and ignores the column).
- fragile: dbUi.ts copies packages/app class strings; header and gutter keep empty room (16.7px, 13+28px) for controls not ported, so columns line up. Both must follow packages/app.
- not tested: drag and drop through the DOM (Story covers DroppedCard; verified once live), select-cell editing.
- unknown: Tailwind generates only class tokens it finds in its scanned sources; every token used here exists in packages/app, a new one may not be generated.
- untouched: page width (.page max-width 720px in the shell) is NO-8's pixel-parity scope; views were diffed at a forced 1000px width.
- env: ports 3100/5190 were taken by effect-ui-rework's dev servers; the proof ran on 3120 (server) / 5192 (app-effectui) / 5193 (packages/app).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Table and board views of databases ported to packages/app-effectui on Effect UI.

- DbApi (seam over the typed RPC client) + PageDatabases / DatabaseRows queries.
- DatabaseProvider shares view state (type, group by, filters, sorts) with DatabaseToolbar, TableView, BoardView.
- Table: every field type displayed, title/text/number/date/select/checkbox edits, new record, footer calculations, status line.
- Board: grouped by select, drag a card to another column, + New per column.
- Filters/sorts reuse packages/app's filterEngine and viewConfig; classes copied from packages/app (Tailwind).
- Inline database blocks and orphan databases render on a page.

Tests: bun --bun tsc --noEmit -p packages/app-effectui; vitest 81/81.
<!-- SECTION:FINAL_SUMMARY:END -->
