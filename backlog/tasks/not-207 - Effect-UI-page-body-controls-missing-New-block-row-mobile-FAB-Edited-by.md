---
id: NOT-207
title: 'Effect UI: page body controls missing (New block row, mobile FAB, Edited by)'
status: done
assignee:
  - '@claude'
created_date: '2026-11-27 15:36'
updated_date: '2026-11-27 16:07'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 171000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app-effectui page view lacks three things packages/app shows: the '+ New block' row after the last block, the mobile floating add-block button, and the 'Edited by <name>' line in the page header. The first two create a block (a behaviour, kept out of the NO-13 pixel pass); the third needs updatedBy in the page summary plus the members query. Together they are most of the remaining page/backlinks/page-menu/emoji mobile diff (1.2-2.7% frame).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 '+ New block' row and mobile FAB append a paragraph block and focus it, as in packages/app
- [x] #2 Page header shows 'Edited by <name>' (or '<key> (API key)') like packages/app
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. BlockEditor: ClickedNewBlock message (+ New block row and mobile FAB, both after the last block), appends a paragraph at last index + 1, focuses it, saves via existing CreateBlock.
2. PageSummary gains optional updatedBy/updatedByKeyName; PageHeader reads WorkspaceMembers (shellQueries) and shows Edited by <name> or <key> (API key).
3. Story test for the message, Scene test for the row/FAB and Edited by line.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-14:
- BlockEditor: ClickedNewBlock { newId } (row + .fab-add-block), appends a paragraph at last index + 1, focused, through the existing CreateBlock.
- PageHeader reads WorkspaceMembers (shellQueries) for Edited by; PageSummary gains optional updatedBy/updatedByKeyName (the server already sends them).
- PresenceAvatars with nobody else renders a hidden span: the empty one took a flex gap (star 8px off).
- Todo spacing: styles.css joins bulletList and todo rows like packages/app's relabel does, without relabelling.
- Also in NO-14: /w/:slug opens the first root page (OpenFirstPage, Router.replace). packages/app tries the last visited page first; not ported.
- Re-shoot: page 0.00/0.00, tree 0.00/0.00 (desktop/mobile). Screenshot pairs not kept in repo.
- Not ported: the empty-page drop zone (This page is empty + New block) when a page has no block and no database.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Page view now matches packages/app: '+ New block' row and mobile floating button append a focused paragraph (existing CreateBlock), the header shows 'Edited by <name>' or '<key> (API key)', todo rows sit at packages/app's spacing, and /w/:slug opens the first page.

Tests: BlockEditor Story (append + focus) and Scene (both buttons create, new editor saves), PageHeader Scene (member, API key, unknown editor), App play (workspace root opens first page).
Visual: page and tree 0.00% frame diff on desktop and mobile.
<!-- SECTION:FINAL_SUMMARY:END -->
