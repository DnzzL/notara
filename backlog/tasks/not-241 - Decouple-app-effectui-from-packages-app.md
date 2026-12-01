---
id: NOT-241
title: Decouple app-effectui from packages/app
status: needs-triage
assignee: []
created_date: '2026-12-01 16:58'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 204000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
app-effectui still imports 17 modules from packages/app via package.json imports (#rpc-client, #rest-client, #uploader, #editor-schema, #block-editing, #block-types, #block-document, #block-navigation, #page-reference, #page-reference-menu, #consent, #analytics, #filter-engine, #view-config, #aggregate, #formula, #multi-select), plus styles.css (1911 l.), publicDir and Dockerfile COPY. Copy cost: ~2700 l. TS + 1911 l. CSS + public/. packages/app is the rollback path (FRONT=app), so decoupling means duplication until it is deleted. Split off NO-37.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 app-effectui has no import path into packages/app
- [ ] #2 Docker image and visual parity unchanged
<!-- AC:END -->
