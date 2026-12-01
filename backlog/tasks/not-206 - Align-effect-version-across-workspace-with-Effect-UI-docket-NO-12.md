---
id: NOT-206
title: Align effect version across workspace with Effect UI (docket NO-12)
status: ready-for-human
assignee:
  - '@claude'
created_date: '2026-11-27 15:06'
updated_date: '2026-11-27 15:06'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 169000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
@effect/ui needs effect ^4.1.6 while shared/server/cli/app pinned 4.0.0; app-effectui carried a Vite singleEffect plugin and a root overrides entry to force one copy.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 One copy of effect in bun.lock
- [x] #2 singleEffect plugin and platform-node-shared override removed
- [x] #3 tsc, server tests, app-effectui vitest green; no duplicatePackage diagnostic
- [x] #4 Dev server login still works
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Touches packages/server and packages/shared (version bump only, no ADR beyond updating ADR-011's pin).
- effect, @effect/platform-node, @effect/sql-sqlite-bun: 4.0.0 -> 4.1.6 in shared, server, cli, app (exact pins kept). bun.lock now holds a single effect@4.1.6.
- Root overrides: dropped @effect/platform-node-shared 4.0.0 (it only existed to match the old effect pin; now resolves 4.1.6). Kept the @effect/ui URL override (pins the pkg.pr.new snapshot, unrelated to effect version).
- Breakage 1 (server): boot crashed with 'Service not found: effect/ai/McpServer'; tsc did not catch it. In 4.1.6 the toolkit must be passed as layerHttp({ registrations }). Fixed in packages/server/src/api-v1/mcp.ts.
- Breakage 2 (test only): Effect 4.1 emits flattened anyOf for optional nullable fields (string|null|null instead of anyOf[anyOf[string,null],null]). Same accepted values; openapi-breaking.test.ts compared a nested old union against each new branch. Now compares it against the whole new union. Snapshot untouched.
- app-effectui: singleEffect Vite plugin removed. Browser check: void RPC getMyWorkspaces sends payload null (the bug the plugin guarded against is gone).
- Checks: tsc server/shared/app/app-effectui/cli exit 0; bun test packages/server/test 471 pass 0 fail; vitest 111/111; effect-tsgo diagnostics app-effectui 0 errors 0 warnings.
- Open: Effect 4.0 was chosen for its LTS (ADR-011); whether 4.1.x carries the same LTS guarantee was not checked.
<!-- SECTION:NOTES:END -->
