---
id: NOT-214
title: 'Effect UI: functional QA in a real browser + fixes (docket NO-15)'
status: ready-for-human
assignee:
  - '@claude'
created_date: '2026-11-27 17:27'
updated_date: '2026-11-27 20:11'
labels:
  - bug
dependencies: []
priority: medium
ordinal: 178000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run every main flow in packages/app and packages/app-effectui against one local server and compare behaviour; fix regressions in app-effectui with a Scene/Story test, ticket the rest.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 QA table in notes
- [x] #2 Each fixed defect has a test or a stated reason
- [x] #3 tsc app-effectui and vitest green
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## QA table (browser, same server 3102; old = packages/app :5302, new = app-effectui :5303)

| # | Flow | Old app | New app (before) | Outcome |
|---|------|---------|------------------|---------|
| 1a | Type text, Enter, persist after reload | ok | ok | — |
| 1b | Enter in the middle of a block | first block keeps the head | first block kept the whole text, tail duplicated in new block | fixed 6b9fe2d |
| 1c | Blank page | "This page is empty + New block" | nothing to click, page unwritable | fixed 6b9fe2d |
| 1d | Undo inside a block | ok | ok | — |
| 1e | Slash menu, block types, indent/outdent, drag, [[ menu, non-text blocks, nesting | ok | not ported | ticket NOT-210 |
| 1f | Numbered list marker | "1." | "0." | fixed 253044e (parity; "1." per item in both → NOT-212) |
| 2a | Create / rename / icon / favorite | ok | ok | — |
| 2b | Move (drag to nest) | ok | ok | — |
| 2c | Delete → Trash → Restore | ok | ok | — |
| 2d | Trash / Template picker / Share: Escape, scrim click | close | stayed open | fixed 7d31883 |
| 2e | Templates (Project Tracker) | ok | ok, pageLink shown as placeholder | NOT-210 |
| 3a | Share modal, workspace access | ok | ok | — |
| 3b | Share-to-web link signed out | renders | same text | — |
| 4a | Create database, add property, relation editor, record panel | ok | not ported | ticket NOT-211 |
| 4b | Edit cell, new record, filter, sort, board drag | ok | ok | — |
| 4c | Board Fields menu (NOT-209) | ok | missing | not done: needs ViewState seam + view save (question below) |
| 5a | Cmd+K search | raw HTML snippets | same | pre-existing, NOT-213 |
| 5b | Backlinks | ok | ok | — |
| 5c | Keyboard shortcuts dialog | none in app (global keys only) | Cmd+[ / Cmd+] ok; block keys NOT-210 | — |
| 5d | Onboarding tour 6 steps | ok | ok | — |
| 6a | 390x844 drawer open/close/Escape/scrim/navigate | ok | ok | — |
| 6b | Mobile editor + FAB + board | ok | ok | — |
| 7a | Settings Members role | "Owner" | empty after in-app navigation | fixed b4e3c54 |
| 7b | API keys create / revoke | ok | ok | — |
| 7c | Import dialog, Members & API activity dialog | styled | unstyled browser dialog | fixed 19d1433 |

Question (open): NOT-209 Fields menu - add hiddenFieldIds to DatabaseProvider ViewState (local only, not saved) or wait for view save?

## Tests per fix
- 6b9fe2d empty page: Scene test (BlockEditor.test). Enter-split tail removal: no test - it lives inside the TipTap Mount, vitest runs in node without a DOM and Scene/Play never run mounts; proven in the browser (Thi / rd, kept after reload).
- 7d31883 modal Escape + scrim: Scene test (TrashModal.test) on the shared appUi.modal.
- 253044e numbered run: Scene test (BlockEditor.test).
- b4e3c54 members role: serviceKeys.test guards one key per Query/Command service.
- 19d1433 Import / Members dialogs: Scene tests kept green through the seam; look proven by screenshots only.

## Env
server :3102 DATA_DIR=/tmp/no15/data, packages/app vite :5302 (proxy rewritten by a config in /tmp, packages/app untouched), app-effectui vite :5303.

## Known gaps
- fragile: modal is now a native top-layer dialog; a toast raised while a modal is open paints under its scrim (packages/app's Ark dialog is z-indexed). Not seen in QA.
- not done: NOT-209 (see comment there).
- untouched: db views sit 52px left of packages/app's (gutter), template view switcher reads Table/All vs All: pixel scope, not functional.

Review round (NO-15 r1): c4edc7a toasts render inside the open modal dialog (App.play test); ef25482 page holding only a database no longer shows the empty box (Scene test), Share members query tagged MembersTag. Rebased on effect-ui-rework 9fbf1aa.
<!-- SECTION:NOTES:END -->
