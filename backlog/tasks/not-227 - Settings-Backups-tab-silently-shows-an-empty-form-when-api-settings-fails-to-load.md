---
id: NOT-227
title: >-
  Settings: Backups tab silently shows an empty form when /api/settings fails to
  load
status: needs-triage
assignee: []
created_date: '2026-11-28 17:52'
labels:
  - bug
dependencies: []
priority: low
ordinal: 191000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app BackupsPanel swallows the error of GET /api/settings (.catch(() => {})). A non-admin, or a server error, shows the default form as if nothing was configured; Save then fails with a 403 toast. The effect-ui port shows « Could not load backup settings ». Found by the NO-26 parity audit (row settings-backups-denied).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A failed settings load is reported to the person, not shown as an empty form
<!-- AC:END -->
