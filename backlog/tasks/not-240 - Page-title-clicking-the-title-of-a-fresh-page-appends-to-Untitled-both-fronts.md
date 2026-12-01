---
id: NOT-240
title: >-
  Page title: clicking the title of a fresh page appends to 'Untitled' (both
  fronts)
status: needs-triage
assignee: []
created_date: '2026-12-01 14:47'
updated_date: '2026-12-01 15:16'
labels:
  - bug
dependencies: []
priority: low
ordinal: 203000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
New pages are stored with the real title 'Untitled'. Clicking the h1 seeds the title input with that value and puts the caret at the end (packages/app BlockEditor.tsx handleTitleSave/setTitleValue(currentPage.title); app-effectui PageHeader.ts ClickedTitle), so typing gives 'UntitledSmoke page'. Same code path in both fronts: parity, not an app-effectui regression (seen in NO-33 smoke, triaged in NO-35). Fix both together: select the text on focus, or seed '' when title is 'Untitled'.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Typing a title on a freshly created page replaces 'Untitled' in packages/app and app-effectui
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Reproduced live in NO-35 (same account, 'Untitled' page, real keystrokes). packages/app: click h1 -> input shows 'Untitled' but is NOT focused (activeElement=BODY, no autoFocus); typed keys go nowhere until the input is clicked; click input, End, type 'Smoke page' -> h1 'UntitledSmoke page'. app-effectui: click h1 -> input focused, caret at end; typing 'Smoke page' -> 'UntitledSmoke page'. Same end result; app-effectui is slightly better (it focuses). Fix both: select the text on focus.
<!-- SECTION:NOTES:END -->
