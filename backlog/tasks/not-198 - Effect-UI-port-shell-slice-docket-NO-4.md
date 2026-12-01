---
id: NOT-198
title: 'Effect UI port: shell slice (docket NO-4)'
status: needs-triage
assignee: []
created_date: '2026-11-27 10:37'
updated_date: '2026-11-27 11:25'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 165000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Port of the workspace shell (sidebar, search, trash, share, presence, toasts…) from packages/app to packages/app-effectui. Docket task NO-4, builds on NOT-196.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Slice works against a local server
- [ ] #2 tsc passes for packages/app-effectui
- [ ] #3 bun test packages/server/test green
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PORTED: Toaster (Provider+reader), TrashModal (Query+Commands, tag invalidation, inline purge confirm), SearchModal (debounced Query, keyboard nav), KeyboardShortcuts (Ctrl/Cmd+K, /, ?, Esc via HtmlSubscription.shortcuts, in ShellChrome), PresenceAvatars (view only). Wired into WorkspaceShell sidebar.

GAP not done: SharePageModal, ShareToWebSection, BacklinksPanel, PageMenu, OnboardingTour, TemplatePicker, EmojiPicker (not ported).

GAP not done: Sidebar actions (create/rename/move/delete/drag-reorder pages, workspace switcher); sidebar is still the NO-2 read-only tree.

GAP not done: PresenceAvatars has no live feed (SSE /api/presence/stream + heartbeat) - props only, not mounted on the page.

GAP not done: no CSS for modals/toasts/shell-chrome (styles.css is the NO-2 11 lines); modals render unstyled, no focus trap / focus restore.

GAP not tested: opening Search/Trash from ShellChrome scene - child component queries cannot be settled from the parent scene; covered by App.play (trash) and the live run (search).

GAP fragile: SearchModal fires a query with empty string on open (server answers []). Debounce 150ms like React.

GAP unknown: Ctrl/Cmd+K and / shortcuts verified in code only, not in a real browser session. '?' tested in Scene.

FRAGILE: packages/shared must be built (tsc in packages/shared) before vitest in app-effectui, else '@notara/shared' fails to resolve (pre-existing from NO-2).

PARITY pass (owner direction): app-effectui now imports packages/app/src/styles.css (tokens, fonts link in index.html, Tailwind v4 plugin); Trash/Search/Toaster/Presence/search trigger use the app's classes verbatim (appUi.ts holds the copied Modal/Button class strings). Removed my invented Shortcuts dialog: the app's KeyboardShortcuts is Cmd+[ ] history, Cmd+Z/D/Shift+Arrows block ops, Cmd+K lives in SearchModal.

GAP not done (parity): modal backdrop click-to-close (no stopPropagation in Effect UI EventOptions); search input autofocus; Recent pages section in search; toast auto-dismiss + description/action; open animation state; Trash button lives in WorkspaceSwitcher menu in the app (here a ghost button under the search trigger).

GAP not done: block shortcuts Cmd+Z/Cmd+D/Cmd+Shift+Arrows (need block store, NO-5). Cmd+[ / ] done.

GAP not tested: side-by-side with the React app in a browser - packages/app vite proxy is hardwired to :3000 (shared with other agents). Parity checked by identical class strings + screenshots of the port only.

FRAGILE: appUi.ts duplicates class strings from packages/app/src/components/ui; drifts silently until the pixel-parity task.
<!-- SECTION:NOTES:END -->
