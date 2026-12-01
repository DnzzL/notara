---
id: NOT-218
title: 'packages/app: relation picker misses records created since the page opened'
status: needs-triage
assignee: []
created_date: '2026-11-27 18:40'
labels:
  - bug
dependencies: []
priority: low
ordinal: 182000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found while comparing with the Effect UI port (NO-17). packages/app's relation editor lists the target's records from dbRecordCache, filled once when the page mounts. Repro: new database, add a relation to itself, + New record, open Link in the record panel: 'Search records…' shows nothing. The Effect UI port reads the records with the database contents and lists them.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The relation picker lists records created after the page opened
<!-- AC:END -->
