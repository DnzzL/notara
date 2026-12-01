---
id: NOT-213
title: Search results show raw HTML in block snippets
status: needs-triage
assignee: []
created_date: '2026-11-27 17:27'
labels:
  - bug
dependencies: []
priority: low
ordinal: 177000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Seen in both packages/app and app-effectui (NO-15 QA). Cmd+K, type 'Sprint' in a Project Tracker workspace: block hits read '<h2>Sprints</h2>', '<p>Group work ... <strong>relation</strong>.</p>'.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Block hits show plain text, marks dropped, tags never visible
<!-- AC:END -->
