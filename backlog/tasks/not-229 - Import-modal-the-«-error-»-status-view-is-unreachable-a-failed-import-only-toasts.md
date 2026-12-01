---
id: NOT-229
title: >-
  Import modal: the « error » status view is unreachable; a failed import only
  toasts
status: needs-triage
assignee: []
created_date: '2026-11-28 17:52'
labels:
  - bug
dependencies: []
priority: low
ordinal: 193000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app ImportModal sets status back to idle on failure and raises a toast, so the status === 'error' branch (✗, Close / Try again) is dead code. The effect-ui port now behaves the same (toast + back to the file) after the NO-26 parity audit.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Either the error view is used or it is removed
<!-- AC:END -->
