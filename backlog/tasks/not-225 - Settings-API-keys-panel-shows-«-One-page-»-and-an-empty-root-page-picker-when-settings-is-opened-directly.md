---
id: NOT-225
title: >-
  Settings: API keys panel shows « One page » and an empty root-page picker when
  /settings is opened directly
status: needs-triage
assignee: []
created_date: '2026-11-28 17:52'
labels:
  - bug
dependencies: []
priority: low
ordinal: 189000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app ApiKeysPanel reads pages from usePageStore, which is only filled once a workspace page was opened. Load /settings/<slug> cold: a key limited to a page prints « One page » instead of its title, and the « Key root page » select lists only « Whole workspace ». Found by the NO-26 parity audit; the effect-ui port always loads the page list, so it prints the title.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A key limited to a page shows that page's title on a cold load of /settings/<slug>
- [ ] #2 The root-page select lists the workspace's pages on a cold load
<!-- AC:END -->
