---
id: NOT-204
title: 'Effect UI port: shell remainder (docket NO-11)'
status: ready-for-agent
assignee:
  - '@claude'
created_date: '2026-11-27 14:36'
updated_date: '2026-11-27 16:16'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 169000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Finish what NO-4 left in packages/app-effectui, pixel-faithful to packages/app: share modal + share to web, backlinks, page menu, onboarding tour, template picker, emoji picker, sidebar page actions, workspace switcher in the sidebar, search autofocus/recent pages, trash concurrent ops, live presence. Base: effect-ui-rework.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every listed component renders and works against a local server
- [x] #2 tsc -p packages/app-effectui and vitest green
- [x] #3 Remaining gaps listed in the task notes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Gaps (NO-11 slice):
- not done: EditedBy ("Edited by …" in the page header), page cover, sidebar resize handle and width/collapsed persistence (localStorage), Import entry is NO-3's ImportModal (kept), keyboard-only drag (Alt to force nest; dnd-kit's pointer sensor replaced by native HTML drag on the ⋮⋮ handle).
- deviation: clicking a page row navigates without toggling its branch (Ark's tree toggles on row click); the ▶ toggles.
- deviation: tour tooltips have no arrow; the dialog steps use a scrim backdrop, tooltip steps a spotlight (Ark draws both); tooltip placement is computed from the target rect once per step (no reflow on resize).
- deviation: toasts show title only ("Failed: <reason>"), no description: the port's Toaster has no description field (NO-4 gap).
- not done: presence block locks/focus and live block edits from the SSE stream (NO-5 editor); presence query keeps the stream open idleTimeToLive=0 after leaving.
- not tested: native drag and drop through a real pointer except one live nest (agent-browser drag); before/after drop zones covered by placement() unit tests only.
- not tested: export download in a browser (ExportPage covered by Story only); clipboard Copy needs a secure context (localhost ok).
- fragile: appUi MENU_ITEM/MENU_ITEM_ACTIVE and the page header's icon-button classes are hand-merged copies of packages/app's cva+tailwind-merge output.
- lint: biome reports organizeImports on BlockEditor.ts, pre-existing on effect-ui-rework (not touched here).
- env: ports 3100/5190 were busy (effect-ui-rework dev servers); proof ran on server :3121, app-effectui :5196, packages/app :5197, effect-ui-rework (before) :5198.

- Review r1 (752ab66): sidebar filter keeps ancestors of a match; ▶ toggle is a keyboard button (Collapse/Expand); shape.md corrected (App never had a top-bar WorkspaceBar).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Rest of the shell ported to packages/app-effectui on Effect UI, pixel-faithful to packages/app.

- Sidebar: tree with create (blank/template), favorite, icon (EmojiPicker), delete, drag to reorder/nest, filter, fold, collapse; NO-3's WorkspaceSwitcher restyled and moved into the sidebar (Trash is now a WorkspaceBar dialog).
- Page: PageHeader (rename, icon, favorite, live presence over SSE, ⋯ PageMenu with Markdown exports), SharePageModal + ShareToWebSection, BacklinksPanel, OnboardingTour from Help.
- SearchModal focuses its input, sends no empty query, lists recent pages; TrashModal runs ops on several rows at once.
- Seams: ShellApi gains page writes; new ShareApi (ACL, members, public link).

Tests: tsc 0 errors; vitest 150/150; bun test packages/server/test 471 pass.
<!-- SECTION:FINAL_SUMMARY:END -->
