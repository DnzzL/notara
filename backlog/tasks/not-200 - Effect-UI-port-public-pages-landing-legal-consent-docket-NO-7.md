---
id: NOT-200
title: 'Effect UI port: public pages, landing, legal, consent (docket NO-7)'
status: ready-for-human
assignee: []
created_date: '2026-11-27 10:54'
updated_date: '2026-11-27 15:36'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 166000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Port of landing, privacy, terms, agents, pricing/docs redirects, shared page /p/:token, admin, ConsentBanner, AnalyticsIdentity, DemoBanner, AboutPanel to packages/app-effectui. consent.ts opt-in rule reused unchanged; no new SDK.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Slice works against a local server
- [x] #2 tsc app-effectui + server tests green
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
GAPS
- fragile: shared page /p/:token flattens TipTap HTML to text (marks, links, inline images lost); old reader sanitised via the editor schema. Rich rendering = HTML whitelist walker or TipTap Mount (see NO-5).
- not done: Settings route is a placeholder in App.ts (no settings view exists on effect-ui-rework); AboutPanel exported + scene-tested but mounted nowhere until Settings lands.
- not done: signed-in Home shows WorkspaceList, not the old index logic (resume last workspace / redirect to /workspaces). Demo visitor = better-auth anonymous user, an approximation of 'only demo workspaces'.
- not done: toaster not used for demo/admin errors (inline role=alert instead); admin delete uses inline confirm, not window.confirm.
- not done: AnalyticsIdentity ForgetUser runs on SignedIn→SignedOut check only; no sign-out UI exists yet.
- not tested: PostHog init after real Accept (consent.ts/analytics.ts reused via #consent/#analytics aliases, unchanged); Play tests for public routes signed out.
- untouched: join/forgot/reset pages wired into App.ts as-is from NO-3; App.ts previously did not match its routes (tsc failed on integration branch).
- unknown: /mcp is not proxied by the vite dev server (only /api, /llms.txt).
<!-- SECTION:NOTES:END -->

## Comments

<!-- COMMENTS:BEGIN -->
author: @claude
created: 2026-11-27 15:36
---
NO-13 (NOT-205): /p/:token now renders blocks through the editor's TipTap schema mounted read-only, as packages/app's ReadOnlyPage; the 'flattens TipTap HTML to text' gap above is resolved.
---
<!-- COMMENTS:END -->
