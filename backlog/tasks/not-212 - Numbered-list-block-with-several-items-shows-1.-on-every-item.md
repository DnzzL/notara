---
id: NOT-212
title: Numbered list block with several items shows 1. on every item
status: needs-triage
assignee: []
created_date: '2026-11-27 17:27'
labels:
  - bug
dependencies: []
priority: low
ordinal: 176000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Seen in both packages/app and app-effectui (NO-15 QA). New page > Project Tracker > Project Brief: the Milestones list (one numberedList block holding 4 items) shows '1.' four times. Cause: styles.css sets counter-set: numbered-run var(--numbered-run) on every li::before, so every item of one block gets the block's run index.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Items of one numbered block count 1, 2, 3, 4; separate numbered blocks keep their run numbering
<!-- AC:END -->
