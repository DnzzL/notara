---
id: NOT-238
title: >-
  app-effectui: Calendar scene test depends on today's date (fails on the 1st of
  a month)
status: wontfix
assignee: []
created_date: '2026-12-01 10:31'
updated_date: '2026-12-01 14:47'
labels:
  - bug
dependencies: []
priority: medium
ordinal: 201000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
CalendarView.scene.test.ts 'a record sits on its day; the next month holds the other' fails on 2026-12-01: after two Previous month clicks 'Write spec' (Due = today) is still present. Date-dependent test, fails in CI on some days.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Test passes on any date (inject a fixed clock or fixed dates)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Duplicate of NO-34 (docket), already merged into effect-ui-rework (f2e33dd: calendar scene test no longer date-dependent). Closed in NO-35; no files deleted.
<!-- SECTION:NOTES:END -->
