---
id: NOT-202
title: 'Effect UI: pixel-parity pass against packages/app (NO-8)'
status: needs-triage
assignee: []
created_date: '2026-11-27 11:52'
updated_date: '2026-11-27 14:06'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 167000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Visual-diff loop (tools/visual-diff: seed.mjs + shoot.mjs, agent-browser + pixelmatch, dev-only) and first parity fixes for packages/app-effectui. Old app on :5173, Effect UI on :5191, same seeded server, 1440x900 and 390x844.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Per-route screenshot pairs and diff table recorded in notes
- [x] #2 login, workspaces, page view, landing under 1% frame diff on desktop
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Diff % per route (pixelmatch 0.1). frame = diff px / all px; ink = diff px / non-background px. Old app dev build, devtools badge removed, hero video frozen, consent preset. Full before/after table (corrected to baseline.md) and screenshot pairs: .docket/proof.md, .docket/pairs/.

After (frame/ink): login, workspaces, landing 0.00/0.0 desktop+mobile; page 0.46/2.3 desktop, 4.56/28.8 mobile (baseline 1.83/8.9, 5.62/33.8); tree 0.19/1.0, 1.20/14.8; share 0.68/34.5, 2.54/34.6; settings 1.08/8.1, 3.45/15.6; privacy 0.09/0.1, 0.00; terms 0.00, 0.01.

Method: app-effectui imports packages/app/src/styles.css as is; the Tailwind vite plugin and tailwindcss devDeps came from NO-4, NO-8 only adds the @source for the shared button recipe (buttonStyles.ts, split out of Button.tsx, no behaviour change, reused via #button-styles). cva and tailwind-merge are declared in app-effectui as deps shared with packages/app. Markup of login, forgot/reset/join (shared authChrome.ts), workspaces, workspace shell/sidebar/switcher, page header, block rows and the settings page frame follows the old app's classes.

Remaining: page header star/Edited-by/more actions, New block and backlinks rows, mobile FAB, New page/Help footer, switcher menu section labels, settings panels inner markup, share page. Reproduce: header of tools/visual-diff/shoot.mjs.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
See notes.
<!-- SECTION:FINAL_SUMMARY:END -->
