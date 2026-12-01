---
id: NOT-222
title: 'Effect UI: Save as view input reveals every view''s action buttons'
status: needs-triage
assignee: []
created_date: '2026-11-27 21:03'
labels:
  - bug
dependencies: []
priority: low
ordinal: 186000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In app-effectui, opening the view switcher and clicking « Save as view » shows the ★/✏/🗑 action strip on every saved-view row at once. Cause: the strip uses Tailwind group-focus-within:flex, which matches ANY ancestor .group with focus inside; the editor block wrapper (div.group.relative.flex.items-start) holds the focused name input. packages/app only shows the strip on hover of one row. Found by visual-diff row save-as-view (NO-20), under 1% so not fixed there.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With the Save as view input focused, no row action strip is visible
- [ ] #2 Keyboard focus on a row's own action still reveals that row's strip only
<!-- AC:END -->
