---
id: NOT-237
title: >-
  packages/app: right-click block menu clamp too small, Delete cut off at
  viewport edge
status: needs-triage
assignee: []
created_date: '2026-11-30 05:46'
labels:
  - bug
dependencies: []
priority: low
ordinal: 200000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app clamps a right-click block menu with items*32+20 px (148px for 4 entries) but the menu is 178px tall, so near the bottom edge the last entry (Delete) overflows the viewport. The effect-ui port copies the rule for parity (BlockEditor.ts). Seen in tools/visual-diff row block-menu-right-edge (both apps).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Right-click near the bottom edge keeps every menu entry inside the viewport
<!-- AC:END -->
