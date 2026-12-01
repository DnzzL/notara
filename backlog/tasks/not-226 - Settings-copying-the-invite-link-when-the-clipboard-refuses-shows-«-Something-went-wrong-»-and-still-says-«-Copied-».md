---
id: NOT-226
title: >-
  Settings: copying the invite link when the clipboard refuses shows « Something
  went wrong » and still says « Copied! »
status: needs-triage
assignee: []
created_date: '2026-11-28 17:52'
labels:
  - bug
dependencies: []
priority: low
ordinal: 190000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app settings route: handleCopy calls navigator.clipboard.writeText without awaiting it. When the browser denies the write, the rejection reaches the global handler (generic « Something went wrong » toast with the raw DOMException) and the button still flips to « Copied! ». The effect-ui port shows an inline « Could not copy the link » and keeps « Copy ». Found by the NO-26 parity audit (row settings-copy-denied).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A refused clipboard write shows a specific error and does not show « Copied! »
<!-- AC:END -->
