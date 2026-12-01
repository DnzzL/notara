---
id: NOT-203
title: 'Effect UI: reconcile NO-3 (auth/settings) into effect-ui-rework (docket NO-10)'
status: done
assignee:
  - '@claude'
created_date: '2026-11-27 13:31'
updated_date: '2026-11-27 13:33'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 168000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Merge branch no-3-effect-ui-port-auth-workspaces-settings into effect-ui-rework, resolving the semantic conflict between NO-7's SessionUser session model and NO-3's signedIn/SignedOut model.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 NO-3 branch is an ancestor of the result
- [x] #2 app-effectui type-checks and all its vitest suites pass
- [x] #3 Browser: login -> workspaces -> workspace page -> settings works
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Conflicts (git merge of NO-3 into effect-ui-rework @721a3bf):
- vite.config.ts: proxy = union -> /api, /import-notion, /health, /llms.txt.
- main.ts: kept rework side (ShellApi, DbApi layers, origin prop); NO-3 only added AuthApi/AdminApi, already present.
- App.ts: session stays NO-7's SessionUser (isAnonymous -> demoVisitor, IdentifyUser/ForgetUser, StartedDemo). Added NO-3's SignedOut message, SettingsPage, WorkspaceBar above WorkspaceRoute, JoinPage keyed by token, CurrentUser layer.
- App.play.test.ts: dropped the {} as never AuthApi/AdminApi stubs, NO-3's FakeAuthApi/FakeAdminApi cover both; NO-3 tests now pass appProps (origin).

Decisions:
- After login -> /workspaces (packages/app login.tsx navigates there). NO-7 sent to Home; NO-3 to Workspaces.
- isPublic: kept NO-7's exhaustive match (landing, legal, agents, shared, NotFound public); NO-3's 3-route version dropped.
- origin: from App props (NO-7) instead of NO-3's module-level globalThis.location const.
- SignedOut also runs ForgetUser and clears demoVisitor (analytics: next anonymous visit is not this user).
- SessionProvider (NO-3, queries CurrentUser) wraps only gated routes, so public pages make no extra session request.
- SignedIn keeps NO-7's guard (no-op when already signed in) plus NO-3's re-check rationale.

Gaps:
- WorkspaceBar and settings panels are unstyled (NO-3 markup has no Tailwind classes; same on NO-3 branch). Bar sits above the shell, not in the sidebar.
- No play test for 'demo visitor signs out'.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
NO-3 merged into effect-ui-rework on this branch. Session = NO-7 SessionUser + analytics + demo, plus NO-3 SignedOut, settings/join routes, WorkspaceBar, fakes. Sign-in lands on /workspaces like packages/app. Proxy: /api, /import-notion, /health, /llms.txt.

Tests: tsc 0; vitest 21 files / 109 tests green; browser login -> workspaces -> page -> settings -> sign out on :5196/:3117.
<!-- SECTION:FINAL_SUMMARY:END -->
