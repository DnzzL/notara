---
id: NOT-221
title: 'Effect UI: final pixel-parity table (NO-18)'
status: ready-for-human
assignee: []
created_date: '2026-11-27 20:39'
updated_date: '2026-11-27 20:55'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 185000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Final pixel-parity table of packages/app-effectui vs packages/app on effect-ui-rework (NO-2..17), 55 rows, 1440x900 + 390x844, one seeded server. Screenshot pairs not kept in repo.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every route and surface shot in both viewports, each row under 1% frame or with a written reason
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
| route | viewport | before frame / ink % | final frame / ink % | popover x,y,w,h app / port (final) |
|---|---|---|---|---|
| login | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| login | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| landing | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| landing | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| privacy | desktop | 0.09 / 0.1 | 0.09 / 0.1 |  |
| privacy | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| terms | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| terms | mobile | 0.01 / 0.0 | 0.01 / 0.0 |  |
| share | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| share | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| workspaces | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| workspaces | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| tree | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| tree | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| page | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| page | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| settings | desktop | 0.05 / 0.4 | 0.05 / 0.4 |  |
| settings | mobile | 0.04 / 0.2 | 0.04 / 0.2 |  |
| page-menu | desktop | 0.00 / 0.0 | 0.00 / 0.0 | 1200,86,200,114 / 1200,86,200,114 |
| page-menu | mobile | 0.00 / 0.0 | 0.00 / 0.0 | 318,768,52,52 / 318,768,52,52 |
| share-modal | desktop | 0.02 / 0.0 | 0.02 / 0.0 | - / - |
| share-modal | mobile | 0.06 / 0.1 | 0.06 / 0.1 | - / - |
| backlinks | desktop | 0.00 / 0.0 | 0.00 / 0.0 | - / - |
| backlinks | mobile | 0.00 / 0.0 | 0.00 / 0.0 | 318,768,52,52 / 318,768,52,52 |
| emoji | desktop | 0.02 / 0.1 | 0.02 / 0.1 | 300,83,320,360 / 300,83,320,360 |
| emoji | mobile | 0.06 / 0.1 | 0.06 / 0.1 | 318,768,52,52 / 318,768,52,52 |
| templates | desktop | 0.01 / 0.0 | 0.01 / 0.0 | - / - |
| templates | mobile | 0.06 / 0.1 | 0.06 / 0.1 | 318,768,52,52 / 318,768,52,52 |
| search | desktop | 0.00 / 0.0 | 0.00 / 0.0 | - / - |
| search | mobile | 0.00 / 0.0 | 0.00 / 0.0 | 318,768,52,52 / 318,768,52,52 |
| trash | desktop | 0.02 / 0.0 | 0.02 / 0.0 | - / - |
| trash | mobile | 0.06 / 0.1 | 0.06 / 0.1 | 318,768,52,52 / 318,768,52,52 |
| db-table | desktop | 0.41 / 1.8 | 0.41 / 1.8 |  |
| db-table | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| db-board | desktop | 0.04 / 0.1 | 0.04 / 0.1 | - / - |
| db-board | mobile | 1.50 / 6.8 | 1.50 / 6.8 | - / - |
| gallery | desktop | 0.00 / 0.0 | 0.00 / 0.0 |  |
| gallery | mobile | 0.00 / 0.0 | 0.00 / 0.0 |  |
| gallery-end | desktop | 0.00 / 0.0 | 0.00 / 0.0 | - / - |
| gallery-end | mobile | 0.00 / 0.0 | 0.00 / 0.0 | 318,768,52,52 / 318,768,52,52 |
| slash-menu | desktop | 0.00 / 0.0 | 0.00 / 0.0 | 356,131,272,400 / 356,131,272,400 |
| slash-menu | mobile | 0.00 / 0.0 | 0.00 / 0.0 | 318,768,52,52 / 16,151,272,400 |
| page-ref-menu | desktop | 0.00 / 0.0 | 0.00 / 0.0 | - / - |
| page-ref-menu | mobile | 0.00 / 0.0 | 0.00 / 0.0 | 318,768,52,52 / 318,768,52,52 |
| block-menu | desktop | 0.01 / 0.0 | 0.00 / 0.0 | 350,159,210,178 / 350,159,210,178 |
| view-ref | desktop | 0.31 / 1.2 | 0.31 / 1.2 |  |
| view-ref | mobile | 0.72 / 3.6 | 0.72 / 3.6 |  |
| db-props | desktop | 0.84 / 3.4 | 0.24 / 1.0 |  |
| db-props | mobile | 2.10 / 7.2 | 0.00 / 0.0 |  |
| add-property | desktop | 0.49 / 1.5 | 0.49 / 1.5 | 1100,200,300,387 / 1100,202,300,387 |
| column-menu | desktop | 0.45 / 1.5 | 0.45 / 1.5 | 899,195,257,298 / 901,195,257,266 |
| select-picker | desktop | 1.00 / 3.8 | 0.40 / 1.5 | 1022,238,200,191 / 1023,238,200,191 |
| relation-picker | desktop | 1.47 / 5.6 | 0.48 / 1.9 | 1236,234,200,104 / 1205,234,200,104 |
| record-panel | desktop | 0.55 / 0.6 | 0.00 / 0.0 | - / - |
| record-panel | mobile | 2.10 / 2.1 | 0.02 / 0.0 | - / - |

Over 1% left: db-board mobile 1.50 = board Fields button (NOT-209, deferred by owner until saved views). Not shot on mobile: block-menu, add-property, column-menu, select/relation pickers (packages/app hides the block gutter under 880px and replaces the table by the field strip). view-ref ink 1.2/3.6: packages/app never leaves Loading (NOT-216). record-panel mobile 0.02: packages/app shows formula 0 (NOT-220). column-menu 0.45: Hide column omitted on purpose (NOT-217).

NO-19 re-shot: db-board desktop 0.01 / 0.0, db-board mobile 0.00 / 0.0 (Fields menu landed); db-table and db-props unchanged.
<!-- SECTION:NOTES:END -->
