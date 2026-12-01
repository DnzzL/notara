---
id: NOT-208
title: 'Effect UI: mobile database views (field strip, mobile board)'
status: done
assignee:
  - '@claude'
created_date: '2026-11-27 15:36'
updated_date: '2026-11-27 16:58'
labels:
  - enhancement
dependencies: []
priority: low
ordinal: 172000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Under 880px packages/app swaps the database table for a field strip (MobileRuler/Strip) and the board for MobileBoard; packages/app-effectui keeps the desktop table/board. Source of the db-table 2.91% and db-board 2.31% mobile frame diff in NO-13.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On a phone, the Effect UI database table and board match packages/app's mobile layouts
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-14:
- TableView and BoardView follow HtmlSubscription.onMediaQuery('(max-width: 880px)'), packages/app's useIsCompact breakpoint.
- Table → field ruler (dbStrip.ts tablist, caption, rows, per-field Calculate footer); a tap edits in the bottom sheet with the existing cell editors (text/number/date input, select). Types the port cannot edit (relation, multiSelect, formula…) render disabled.
- Board → one group at a time, strip with counts, + New adds to the shown group; cards read-only.
- dbUi buttons lose leading-none (tailwind-merge drops it in packages/app): toolbar buttons were 26px, now 32px like the app.
- Re-shoot: db-table 0.04 / 0.15, db-board 0.08 / 1.53 (desktop/mobile). Board mobile remainder: packages/app's Fields button (not ported) → NOT-209.
- Differs from packages/app: the record panel is not ported, so a ruler row's name edits the title (sheet) instead of opening the record, and board cards do nothing on tap. No swipe between fields/groups: the strip (tap or arrows) is the only route.

r1 review: the database block row lacked packages/app's data-[block-type=database]:my-2 (8px below every database). Added; db-table 0.01/0.00, db-board 0.04/1.50. Board mobile remainder measured: everything above Group by identical; Group by row +3px, everything from Filter down +5px (Fields button, NOT-209).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
On a phone the Effect UI database table becomes packages/app's field ruler and the board shows one group at a time, both driven by a shared tablist strip (dbStrip.ts) and an 880px media-query subscription.

Tests: DatabaseView.test.ts Scenes (strip picks the field, arrows move along it, sheet edit saves through SaveCell; board strip picks the group, + New adds to it).
Visual: db-table mobile 2.91 → 0.15, db-board mobile 2.31 → 1.53 (remainder = Fields button, NOT-209).
<!-- SECTION:FINAL_SUMMARY:END -->
