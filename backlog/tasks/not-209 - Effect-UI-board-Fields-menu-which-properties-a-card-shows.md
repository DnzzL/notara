---
id: NOT-209
title: 'Effect UI: board Fields menu (which properties a card shows)'
status: ready-for-human
assignee:
  - '@claude'
created_date: '2026-11-27 16:07'
updated_date: '2026-11-27 20:55'
labels:
  - enhancement
dependencies: []
priority: low
ordinal: 173000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app's board toolbar has a Fields button that hides properties on cards (boardHiddenFieldIds in the view config); packages/app-effectui has no such menu. On a phone the button sits next to Group by and makes that row 5px taller, which is the whole remaining db-board mobile diff (1.53% frame) after NO-14.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Board toolbar offers Fields; hiding a property removes it from desktop and mobile cards and persists in the view
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
NO-19. Seam (app-effectui only):

DatabaseProvider.ts — shared ViewState
  ViewState += boardHidden: ReadonlyArray<string>  (field ids hidden on board cards; from the view's config.boardHidden)
  DatabaseProviderMessage += ToggledField { fieldId }
  PickedView(view) both switches and resets (re-applies the saved view; null = All, empty state)
  Contract: ViewState is working state. It is written to the server only by Save (active view) or Save as view (new view). Unchanged: table, board, toolbar read it; only the provider writes it.

DbApi.ts — +3 writes through the typed client
  createView(ws, databaseId, view: NewView): Effect<SavedView, DbApiError>
  updateView(ws, id, patch: ViewPatch): Effect<void, DbApiError>
  deleteView(ws, id): Effect<void, DbApiError>
  NewView = { name, type, groupByFieldId, config }
  ViewPatch = partial { name, type, groupByFieldId, config, isDefault }
  Commands invalidate RecordsTag (DatabaseRows carries the views).

Dirty dot = active view's saved (filters, sorts, boardHidden, groupBy) differs from working state.

Steps: 1 seam+switcher (create/rename/delete/default/save/reset/switch) 2 board Fields menu 3 visual-diff db-table/db-board/db-props both viewports.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-19 (commit 76cdc54, branch no-19-effect-ui-port-saved-database-views-then):
- ViewState += boardHidden, message ToggledField; DbApi += createView/updateView/deleteView.
- ViewSwitcher.ts ports packages/app's ViewSwitcher: switch, Save, Reset, Save as view, rename, delete (inline two-click), default star.
- Board toolbar Fields menu; cards (desktop + phone) leave hidden fields out.
- visual-diff (same seed, before = effect-ui-rework 47b5ba5): db-board mobile 1.50 -> 0.00, desktop 0.04 -> 0.01; db-table 0.41/0.00 and db-props 0.24/0.00 unchanged.
- Open: table Fields menu (brief asked table+board; packages/app has board only) - not built, owner to decide.
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-11-27 17:27
---
NO-15 looked at it: in packages/app, Fields toggles working view state (databaseStore.toggleBoardField) and is only persisted when the view is saved. Saving views is not ported in app-effectui (NOT-211 / NOT-201 notes), so AC #1 'persists in the view' cannot be met alone. Doing the local part means adding a hidden-fields list to DatabaseProvider's shared ViewState (a seam change) - left for an explicit go.
---

author: @claude
created: 2026-11-27 20:44
---
Open question (NO-19): the brief says 'Fields menu on table and board', but packages/app only has it on the board (BoardView.tsx:553); its table has none, and boardHidden only drives cards. Building board only (parity); a table Fields menu would add a diff vs packages/app. Owner to confirm.
---
<!-- COMMENTS:END -->
