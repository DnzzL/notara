---
id: NOT-199
title: 'Effect UI port: auth + workspaces + settings routes (docket NO-3)'
status: ready-for-human
assignee: []
created_date: '2026-11-27 10:51'
updated_date: '2026-11-27 10:51'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 165000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Port of login/register, forgot-password, reset-password, join/$token, workspaces, settings/$slug (members, API keys, backups), ImportModal, WorkspaceSettingsModal and WorkspaceSwitcher into packages/app-effectui. Branch no-3-effect-ui-port-auth-workspaces-settings, built on NO-2's scaffold (NOT-196). packages/app, server and shared untouched.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Slice works against a local server (register, sign in, create/join workspace, members, API keys, backups settings, import)
- [x] #2 bun --bun tsc --noEmit -p packages/app-effectui passes
- [x] #3 bun test packages/server/test green
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Gaps (NO-3):
- not done: styling. Views use the bare spike styles.css; React's Tailwind/Ark look is not reproduced (see before/after shots).
- not done: AboutPanel tab, /admin menu entry, Trash entry, sidebar collapse, toasts (errors are inline), PostHog events (sign_in_succeeded, workspace_joined, import_*), localStorage 'last backup' time.
- not done: Join with an invalid token shows a page with a link instead of redirect + toast.
- not tested: Google sign in (no credentials), forgot/reset password and email invite (no SMTP locally: covered by Scene tests only), Backup Now and Restore (no S3 locally: Scene tests + Save/persist verified for real).
- fragile: WorkspaceBar is mounted by App above the NO-2 shell; NO-4 should move WorkspaceSwitcher into its sidebar. Menu closes on Escape or item click, not on click-outside.
- fragile: App.ts widens the SessionProvider closure with 'as never' (its R check ignores the pages' Router commands), which also hides AdminApi/AuthApi from the type of the layer main.ts must provide. main.ts provides both by hand.
- fragile: ImportModal keeps the File in its Model (restore:false). Fine without SSR/history restore; revisit if either is enabled.
- untouched-by-design: NO-2 files edited (LoginPage rewritten, NotaraApi error code, queries tag, routes, App, vite proxy) - expect conflicts if NO-2 changes again.
- unknown: non-admin users get 'Could not load backup settings' on the Backups tab (React fails silently); 403 is by design (ADMIN_EMAILS).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Ported auth (login/register/Google/resend, forgot, reset, join), workspaces list/create/join, workspace settings page (members + invite, API keys, backups), ImportModal, WorkspaceSettingsModal and WorkspaceSwitcher to Effect UI. Seams: AuthApi + AdminApi services (Better Auth / RPC / REST behind Effect), SessionProvider (shared viewer id), query tags for cache invalidation. 52 Story/Scene/Play tests, tsc clean, server tests 471 pass. Verified for real against a local server in a browser.
<!-- SECTION:FINAL_SUMMARY:END -->
