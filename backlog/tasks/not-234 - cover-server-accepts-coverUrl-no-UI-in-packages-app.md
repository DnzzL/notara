---
id: NOT-234
title: 'cover: server accepts coverUrl, no UI in packages/app'
status: needs-triage
assignee: []
created_date: '2026-11-30 02:05'
labels:
  - enhancement
dependencies: []
priority: low
ordinal: 197000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
pages.ts:89 (updatePage) and the shared schema accept coverUrl, ReadOnlyPage.tsx:230 and the public page render it, but nothing in packages/app lets a person add, change or remove a cover: there is no PageHeader.tsx and no upload path wired to it. Found while porting NO-30 (the ticket assumed an old cover UI; there is none). The port does not build one either (parity).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Decide: build a cover add/change/remove in packages/app (through the attachment upload path), or drop coverUrl from the update API
<!-- AC:END -->
