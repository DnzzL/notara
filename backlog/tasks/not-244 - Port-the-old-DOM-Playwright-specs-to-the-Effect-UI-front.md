---
id: NOT-244
title: Port the old-DOM Playwright specs to the Effect UI front
status: needs-triage
assignee: []
created_date: '2026-12-02 16:43'
updated_date: '2026-12-02 18:13'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 207000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
NO-49 removed the old React front and ported auth.setup, basic and block-types to Effect UI. The other Playwright specs still drive the old DOM (.block-node, input[name=...]) and are not run: block-nesting, board-drag-drop, database-crud, database-views, editor-enter, editor-stale-index, popover-positioning, visual-regression (+ its old-front snapshots), multiuser-{concurrent,editor-lists,editor-shortcuts,editor-undo,live-sync,locks,presence}; plus two test.fixme in multiuser-access and rest-public-share. rest-* and multiuser-access (minus the fixme) run on Effect UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each listed spec drives the Effect UI DOM (or is replaced by an Effect UI play/scene test) and passes in CI
- [ ] #2 visual-regression snapshots are re-taken on Effect UI
- [ ] #3 playwright.config.ts: chromium testMatch widened to all ported specs, multiuser testIgnore gone
<!-- AC:END -->
