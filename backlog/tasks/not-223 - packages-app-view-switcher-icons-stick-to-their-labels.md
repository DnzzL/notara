---
id: NOT-223
title: 'packages/app: view switcher icons stick to their labels'
status: needs-triage
assignee: []
created_date: '2026-11-27 21:03'
labels:
  - bug
dependencies: []
priority: low
ordinal: 187000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In packages/app's ViewSwitcher, the view icon sits flush against the label and a few px higher, because MenuItem wraps all children in one <span class=truncate>, so its gap-2 never applies between icon and text. app-effectui draws the intended gap. Seen in visual-diff rows view-switcher / save-as-view (NO-20).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Switcher rows show the same icon-label gap and vertical alignment as other menu items
<!-- AC:END -->
