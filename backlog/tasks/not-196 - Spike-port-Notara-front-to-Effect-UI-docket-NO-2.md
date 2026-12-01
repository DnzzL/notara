---
id: NOT-196
title: 'Spike: port Notara front to Effect UI (docket NO-2)'
status: ready-for-human
assignee: []
created_date: '2026-11-27 09:45'
updated_date: '2026-11-27 10:23'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 164000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Feasibility + first vertical slice of packages/app on Effect UI (@effect/ui snapshot e0b7cec). Code: packages/app-effectui. Findings in notes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Slice (login + page list + read-only page) runs locally
- [x] #2 tsc passes for packages/app-effectui; server tests unchanged
- [x] #3 Findings + go/no-go written
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Verdict: NO-GO for a full rewrite now (60% sure). GO for one more 2-3 day spike: TipTap inside a Mount.

Why no-go: (1) Effect UI is a public preview, not on npm (pkg.pr.new snapshots only, pinned e0b7cec). (2) Needs effect >=4.1.4; repo pins 4.0.0 everywhere (server, shared, cli, app). A real port = bump effect monorepo-wide first. (3) Editor + database views = ~60% of the front and are the unproven part. (4) Gain is mostly architectural; React perf is not Notara's problem.

## Slice built (packages/app-effectui, ~700 lines + 10 tests)
Login (cookie session via /api/auth), workspace list, page tree sidebar, read-only page via existing rpc-client. 4 Components (App, LoginPage, WorkspaceRoute/Shell/List, PageView), 3 Queries, 2 Commands, Route union with params. Ran against real server: bad password -> error, good -> list -> tree -> blocks, deep links, back button. Tests (vitest 5 + @effect/vitest): 3 Scene (login), 5 Scene (page/tree), 2 Play (full signed-out->login->list, signed-in deep link) with a fake NotaraApi Layer; 10 pass in ~3s, mutation-checked. tsc clean; bun test packages/server/test = 471 pass.

## Inventory -> Effect UI mapping (packages/app = 24.7k lines)
- 16 routes (root, index, login, forgot/reset-password, workspaces, $workspaceSlug, settings, join.$token, p.$token public share, admin, agents, docs, pricing, privacy, terms) -> Route.union + 1 Component each; auth guard = App-level session state (done in slice).
- 6 zustand stores (page, block, database, history, presence, apiKey) -> reads = Query (cache, staleTime, invalidation, optimistic built in); writes = Command (concurrency switch/queue); cross-cutting (current page, selection, undo history, consent) = Provider.
- RPC client (Promise fetch) -> kept; wrapped as NotaraApi service (Effect). Later: Effect RpcClient.
- better-auth/react (useSession) -> plain fetch /api/auth/*; Google OAuth = redirect link.
- consent.ts / analytics.ts / ConsentBanner / AnalyticsIdentity (posthog) -> ConsentProvider + Command/Subscription; no behaviour change. /privacy: Effect UI makes no network/telemetry call itself, so no new processing; but per project rule re-check and update /privacy in the same commit if DevTools or any SDK ships.
- Presence (EventSource) -> Subscription(Stream): natural fit.
- Ark UI (6 files) -> @effect/ui-kit (42 Base UI components: Dialog, Menu, Combobox, Tabs, VirtualList...). Replace, not port.
- dnd-kit (5 files: sidebar tree, board, block reorder) -> Html dragSource/dropTarget (HTML5 DnD only). No pointer/touch/keyboard sortable like dnd-kit: GAP.
- Editor (BlockEditor 1992 lines + 8 TipTap files, DatabaseView 1816 + db/ 13 files) -> see gaps.
- Tailwind v4, PWA/service worker, styles: unchanged (framework-agnostic).

## Gaps
- Editor (hard part): @tiptap/core 2.11 is vanilla, so Mount.makeStream (documented third-party-editor pattern) can host it and extensions (blockEditing, BlockNavigation, PageReference, Details) are reusable. Not reusable: @tiptap/react (useEditor/EditorContent, ReactNodeViewRenderer for Callout + blocks/*.tsx renderers, BubbleMenu/FloatingMenu, SlashMenu/PageReferenceMenu via suggestion+React). Must rebuild node views + menus vanilla/Component. UNPROVEN: not spiked.
- Block content is TipTap HTML; Effect UI has no trusted raw-HTML path. Read-only view needs an HTML->view whitelist walker (current app gets sanitising for free from ProseMirror schema). Slice flattens to text (marks/links lost).
- Drag/drop: see dnd-kit above.
- a11y: ui-kit = Base UI port (focus, ARIA, keyboard) and tests query by role/label, so better default than hand-rolled. Editor a11y stays ours. Not audited.
- SSR: HtmlServer/HtmlHydrate exist; Notara is a static SPA so not needed. Possible bonus: prerender landing.
- Bundle: slice = 355 kB raw / 118 kB gz (effect runtime + @notara/shared RPC schemas, no editor). Current app = 2.4 MB / 605 kB gz. Not comparable until the editor is in. Vendor claim: framework core ~53 kB gz.
- Test tooling: Story/Scene/Play are good (role/label locators, TestClock, real Commands in Play, no browser). Needs vitest >=5 + @effect/vitest; app uses bun test, shared vitest 3 -> second runner. 18 existing bun tests are pure logic (filterEngine, formula, agenda...) and port as-is; 25 Playwright e2e specs hit the DOM and stay valid if roles/labels are kept.
- Tooling friction hit while building: (a) ui-kit peer @effect/ui ^0.0.0 404s on npm -> bun install fails; fixed with root overrides entry (touches root package.json + bun.lock). (b) two effect copies (4.0.0 shared vs 4.1.6) -> Vite split module instances, Schema.Void.ast identity broke the typed client ('Expected null'); fixed with a resolveId plugin forcing one copy. Real fix = single effect version. (c) Effect UI needs exactOptionalPropertyTypes, packages/app does not: importing app/src/rpc-client.ts typechecks it under strict flags and fails; used package imports map '#rpc-client' (runtime = real file, types = d.ts). (d) pre-commit biome binary cannot run on this NixOS box (dynamic linker): commit hook fails, env issue not code.
- Effect UI ships AGENTS.md + ai-docs inside the package: good for agent-driven port.

## Effort (60% confidence, +-50%)
Shell/auth/routes/sidebar/page CRUD: 3-4 wk. Editor via Mount+TipTap incl. menus/node views: 4-6 wk. Database views (table/board/calendar/query bar/records): 4-5 wk. Modals/settings/admin/search/share/import/backups: 2-3 wk. Tests + e2e hardening: 2 wk. Total ~15-20 person-weeks (4-5 months, one dev) + effect bump across server/shared/cli.

## Recommendation
Stay on React for now. If owner still wants it: (1) spike TipTap-in-Mount (2-3 d) = decisive risk; (2) bump effect to >=4.1.6 monorepo-wide as its own PR; (3) then port public routes first (p.$token share, login, workspaces) behind a separate entry; editor/databases last. Re-evaluate when Effect UI lands on npm.

Update: added a real Story test (LoginPage); 11 tests total (1 Story, 7 Scene, 2 Play, 1 pure). Lock drift from bun install: vitest 5 hoisted (shared keeps 3), cli/electron 0.3.0 -> 0.4.1. tsconfig.tests.json excludes packages/app-effectui.
<!-- SECTION:NOTES:END -->
