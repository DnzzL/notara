---
id: NOT-210
title: >-
  Effect UI: block editor interactions not ported (slash menu, indent, drag,
  page refs, non-text blocks)
status: needs-info
assignee:
  - '@claude'
created_date: '2026-11-27 17:27'
updated_date: '2026-11-27 18:18'
labels:
  - enhancement
dependencies: []
priority: high
ordinal: 174000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by NO-15 browser QA (packages/app vs packages/app-effectui, same server). The Effect UI editor (app-effectui/src/BlockEditor.ts, NOT-197 spike) only edits text blocks and splits on Enter. Repro on any page of the Effect UI app: (1) type / in a block: no slash menu, the slash stays as text; (2) Tab in a block: focus leaves the editor, no indent; Shift+Tab no outdent; (3) no block drag handle or + gutter; (4) type [[ : no page-reference menu; (5) a template page (New page > Project Tracker) shows a dashed 'pageLink' placeholder where the app shows the Project Brief link card; image/file/people/viewReference same; (6) blocks with parentId render flat (no nesting); (7) Backspace at block start does not merge; Cmd+D / Cmd+Shift+Up/Down do nothing. Undo inside one block works.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Slash menu creates every block type the app's menu offers
- [x] #2 Tab/Shift+Tab indent and outdent; nested blocks render nested
- [x] #3 Blocks reorder by drag; Backspace merges; Cmd+D and Cmd+Shift+arrows work
- [ ] #4 [[ opens the page-reference menu; pageLink and other non-text blocks render as in the app
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-16 (branch no-16-effect-ui-port-the-block-editor-interact): editor host reuses packages/app BlockNavigationExtension, PageReferenceExtension + PageReferenceMenu, mergeBlocks/splitBlock/reparentChanges/stepTarget; slash menu, gutter (+, handle menu, native drag), nesting, pageLink/people/image/file/pdf/viewReference renderers ported.
Question (open): AC #4 says [[ opens the page-reference menu, but packages/app opens it on @ at line start ([[ does nothing there, checked in the browser). Kept @ for parity. Which wins?
<!-- SECTION:NOTES:END -->
