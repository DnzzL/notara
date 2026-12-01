---
id: NOT-205
title: 'Effect UI: pixel-parity round 2 on the full shell (NO-13)'
status: ready-for-agent
assignee:
  - '@claude'
created_date: '2026-11-27 15:02'
updated_date: '2026-11-27 15:36'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 170000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Re-shoot every route of packages/app-effectui against packages/app (same seeded server, 1440x900 and 390x844) now the shell is complete, then fix the largest diffs first (ink diff breaks ties). Tooling: tools/visual-diff (seed.mjs, shoot.mjs) from NOT-202.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Diff table covers login, landing, privacy, terms, share, workspaces, tree, page, settings, page menu, share modal, backlinks, templates, emoji, search, trash, db table and board, in both viewports
- [x] #2 login, landing, workspaces, page, tree, settings and share are under 1% frame diff or have a written reason
- [x] #3 No change to packages/app, server or shared; no behaviour change; a11y not regressed
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Baseline (before any fix), pixelmatch 0.1. frame = diff px / all px; ink = diff px / non-background px. Server :3101, old app :5175, Effect UI :5192 (3100/5190 were held by the effect-ui-rework preview). Screenshot pairs not kept in repo. Overlay rows are scripted in shoot.mjs (act); on a phone the sidebar ones go through the drawer.

| route | viewport | frame diff % | ink diff % |
|---|---|---|---|
| login | desktop | 0.00 | 0.0 |
| login | mobile | 0.00 | 0.0 |
| landing | desktop | 0.00 | 0.0 |
| landing | mobile | 0.00 | 0.0 |
| privacy | desktop | 0.09 | 0.1 |
| privacy | mobile | 0.00 | 0.0 |
| terms | desktop | 0.00 | 0.0 |
| terms | mobile | 0.01 | 0.0 |
| share | desktop | 0.68 | 34.5 |
| share | mobile | 2.54 | 34.6 |
| workspaces | desktop | 0.00 | 0.0 |
| workspaces | mobile | 0.00 | 0.0 |
| tree | desktop | 0.16 | 0.9 |
| tree | mobile | 1.20 | 14.8 |
| page | desktop | 0.41 | 2.0 |
| page | mobile | 1.78 | 13.8 |
| settings | desktop | 1.08 | 8.1 |
| settings | mobile | 3.45 | 15.6 |
| page-menu | desktop | 0.41 | 1.8 |
| page-menu | mobile | 1.78 | 7.4 |
| share-modal | desktop | 0.00 | 0.0 |
| share-modal | mobile | 0.88 | 0.9 |
| backlinks | desktop | 0.65 | 3.2 |
| backlinks | mobile | 2.73 | 18.2 |
| emoji | desktop | 0.22 | 0.7 |
| emoji | mobile | 1.21 | 2.1 |
| templates | desktop | 0.00 | 0.0 |
| templates | mobile | 23.92 | 23.9 |
| search | desktop | 0.00 | 0.0 |
| search | mobile | 21.11 | 21.1 |
| trash | desktop | 0.00 | 0.0 |
| trash | mobile | 26.40 | 26.4 |
| db-table | desktop | 0.07 | 0.3 |
| db-table | mobile | 2.91 | 9.4 |
| db-board | desktop | 0.10 | 0.2 |
| db-board | mobile | 2.31 | 5.7 |

After fixes (rebased on effect-ui-rework incl. NO-12). Changed pairs not kept in repo.

| route | viewport | before frame / ink % | after frame / ink % |
|---|---|---|---|
| login | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| login | mobile | 0.00 / 0.0 | 0.00 / 0.0 |
| landing | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| landing | mobile | 0.00 / 0.0 | 0.00 / 0.0 |
| privacy | desktop | 0.09 / 0.1 | 0.09 / 0.1 |
| privacy | mobile | 0.00 / 0.0 | 0.00 / 0.0 |
| terms | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| terms | mobile | 0.01 / 0.0 | 0.01 / 0.0 |
| share | desktop | 0.68 / 34.5 | 0.00 / 0.0 |
| share | mobile | 2.54 / 34.6 | 0.00 / 0.0 |
| workspaces | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| workspaces | mobile | 0.00 / 0.0 | 0.00 / 0.0 |
| tree | desktop | 0.16 / 0.9 | 0.16 / 0.9 |
| tree | mobile | 1.20 / 14.8 | 1.20 / 14.8 |
| page | desktop | 0.41 / 2.0 | 0.41 / 2.0 |
| page | mobile | 1.78 / 13.8 | 1.78 / 13.8 |
| settings | desktop | 1.08 / 8.1 | 0.02 / 0.2 |
| settings | mobile | 3.45 / 15.6 | 0.04 / 0.2 |
| page-menu | desktop | 0.41 / 1.8 | 0.41 / 1.8 |
| page-menu | mobile | 1.78 / 7.4 | 1.78 / 7.4 |
| share-modal | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| share-modal | mobile | 0.88 / 0.9 | 0.88 / 0.9 |
| backlinks | desktop | 0.65 / 3.2 | 0.65 / 3.2 |
| backlinks | mobile | 2.73 / 18.2 | 2.73 / 18.2 |
| emoji | desktop | 0.22 / 0.7 | 0.22 / 0.7 |
| emoji | mobile | 1.21 / 2.1 | 1.21 / 2.1 |
| templates | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| templates | mobile | 23.92 / 23.9 | 0.58 / 0.6 |
| search | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| search | mobile | 21.11 / 21.1 | 0.82 / 0.8 |
| trash | desktop | 0.00 / 0.0 | 0.00 / 0.0 |
| trash | mobile | 26.40 / 26.4 | 0.75 / 0.7 |
| db-table | desktop | 0.07 / 0.3 | 0.07 / 0.3 |
| db-table | mobile | 2.91 / 9.4 | 2.91 / 9.4 |
| db-board | desktop | 0.10 / 0.2 | 0.10 / 0.2 |
| db-board | mobile | 2.31 / 5.7 | 2.31 / 5.7 |

Fixed:
- templates/search/trash mobile: the overlays were rendered inside the sidebar aside, a transformed drawer on a phone, so the fixed scrim was laid out in the drawer. Sidebar now renders them beside the aside, as packages/app does (ShellChrome and WorkspaceBar emit, Sidebar owns the overlay).
- settings: members panel took the app's settings markup; About tab (existing AboutPanel) wired; header title weight 600 not 700.
- share: blocks go through the editor's TipTap schema mounted read-only (packages/app ReadOnlyPage), not flattened to text. Resolves the NOT-200 gap on /p/:token.

Over 1% with a reason:
- page mobile 1.78, backlinks mobile 2.73, page-menu mobile 1.78, emoji mobile 1.21: the '+ New block' row and the mobile FAB are not ported (they create blocks: behaviour, out of a pixel pass) and the header lacks 'Edited by'. NOT-207.
- tree mobile 1.20: packages/app opens the first page on /:slug, Effect UI shows 'Pick a page' (navigation behaviour).
- db-table 2.91 / db-board 2.31 mobile: packages/app swaps in mobile database layouts (MobileRuler, MobileBoard), not ported. NOT-208.
- Todo rows sit 2px lower: packages/app relabels todo rows as bulletList client side (blockTypeFromHtml on TipTap's re-serialised '<ul class="task-list" ...>'), so its list-spacing rule applies; not replicated.
- settings, share-modal: invite/share URLs carry each app's port (5175 vs 5192).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Pixel-parity round 2: every route and overlay re-shot in both viewports (36 rows, table in notes), then the largest diffs fixed.

- Mobile search, trash, templates (21-26% → under 1%): overlays now render beside the sidebar drawer, not inside its transform. ShellChrome and WorkspaceBar emit OpenedSearch/OpenedTrash; Sidebar owns the overlay.
- Settings (3.45% → 0.04% mobile): members panel on the app's markup, About tab (existing AboutPanel), title weight.
- Shared page (2.54% → 0.00%): blocks rendered through the editor's TipTap schema read-only, as packages/app's ReadOnlyPage.
- Tooling: seed adds a backlink, a trashed page and a Tasks database; shoot scripts the overlays and resets localStorage.

Left with reasons: New block row, mobile FAB, Edited by (NOT-207); mobile database layouts (NOT-208); tree route auto-open; todo row 2px quirk.

Tests: tsc -p packages/app-effectui clean, vitest 24 files / 151 tests green; new play test: trash and templates dialogs are outside the sidebar.
<!-- SECTION:FINAL_SUMMARY:END -->
