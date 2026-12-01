---
id: NOT-231
title: >-
  packages/app: a record with no title shows a blank card on the desktop board
  (« Untitled » on mobile)
status: needs-triage
assignee: []
created_date: '2026-11-29 20:05'
labels:
  - bug
dependencies: []
priority: low
ordinal: 195000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
components/db/BoardView.tsx:172 prints record.record.title as is, so an untitled card is blank on the desktop board; MobileBoard (and the rest of the app) print « Untitled ». Found while shooting the board rows of NO-29; the port prints « Untitled » on both (BoardView.ts). Repro: + New in a board column, desktop width.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Desktop board card of an untitled record reads « Untitled »
<!-- AC:END -->
