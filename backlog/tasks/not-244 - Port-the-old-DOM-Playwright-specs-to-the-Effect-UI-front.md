---
id: NOT-244
title: Port the old-DOM Playwright specs to the Effect UI front
status: needs-triage
assignee: []
created_date: '2026-12-02 16:43'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 207000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
NO-49 removed the old React front. Playwright specs written for its DOM (.block-node, .ProseMirror, [data-new-page], input[name=...]) are no longer run: basic, block-*, board-drag-drop, database-*, editor-*, popover-positioning, visual-regression (+ its old-front snapshots), auth.setup.ts, and multiuser-{concurrent,editor-lists,editor-shortcuts,editor-undo,live-sync,locks,presence}; plus two test.fixme in multiuser-access and rest-public-share. API-level specs (rest-*, multiuser-access) still run on Effect UI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each listed spec drives the Effect UI DOM (or is replaced by an Effect UI play/scene test) and passes in CI
- [ ] #2 playwright.config.ts has its setup + chromium projects back, the testIgnore in the multiuser project is gone
- [ ] #3 visual-regression snapshots are re-taken on Effect UI
<!-- AC:END -->
