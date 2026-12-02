---
id: NOT-242
title: >-
  Server: pageFromRow throws RangeError on invalid created_at/updated_at →
  opaque Defect
status: needs-triage
assignee: []
created_date: '2026-12-02 01:20'
labels:
  - bug
dependencies: []
priority: low
ordinal: 205000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
listPages returns a Defect 'Invalid Date' (HTTP 200) when a legacy row has a non-ISO created_at/updated_at (e.g. 'garbage', epoch int). Found while investigating NO-42; the whole sidebar fails for one bad row.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A row with an unparsable date does not fail the whole list
<!-- AC:END -->
