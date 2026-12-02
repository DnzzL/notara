# ADR-018: Effect UI reads the workspace through `WorkspaceContext`

**Status:** Accepted
**Date:** 2026-12-02
**Scope:** `packages/app-effectui/src/WorkspaceContext.ts`, `testWorkspace.ts` (NO-39).

## Decision

The workspace being viewed (`origin`, `slug`, `workspace`, `role`) is the value of one headless Provider,
`WorkspaceContext`, mounted by `WorkspaceRoute` (and around the Members tab of `SettingsPage`). A component
below it declares `reads: { ws: WorkspaceContext }` and uses `h.reads.ws` / `$.reads.ws`. No component takes
`origin`, `slug` or `workspace` as a prop to forward it.

- The switcher and the bar read it `optional: true`: they also show on a dead-end page with no workspace.
- A component whose **query** needs the workspace id keeps one `workspaceId` prop: a query's `args` sees props,
  model and queries, never `reads`.
- A scene builds the context through `testWorkspace()` (`.shared(WorkspaceContext, testWorkspace())`);
  `workspaceScene` / `workspaceStory` do it for every scene of a component tree.

## Rejected

- **Keep the props, shrink the schemas**: every layer still forwards them; a new reader touches every parent.
- **A global (module variable / `window.location`)**: not in the message log, so a replay or a scene cannot set it.
