# ADR-019: Monorepo layout — `apps/` deploy, `packages/` share, one-way dependencies

**Status:** Accepted
**Date:** 2026-12-02
**Scope:** Repo layout, workspace names, `apps/server/src` folders, `@notara/shared` entry points (NO-51).

## Decision

```
apps/web       @notara/web      Effect UI front (was packages/app-effectui)
apps/server    @notara/server   the one deployable: RPC + REST v1 + MCP (was packages/server)
apps/cli       @notara/cli      `notara` CLI, published on JSR (was packages/cli)
apps/desktop   @notara/desktop  Electron shell (was packages/electron)
packages/shared @notara/shared  wire schemas, RPC contract, typed errors
```

- **`apps/` = something that runs or ships; `packages/` = code imported by apps.** Folder = package name
  without the scope. Workspaces are `apps/*` and `packages/*`.
- **Source imports go one way:** `web` and `server` import `shared`; `cli` imports nothing (it calls the REST
  API over HTTP). **No app imports another app's source.** What exists between apps is build/runtime
  *artifacts*, not imports, and is the whole list: `desktop` runs `apps/server/src/index.ts` in dev, bundles
  the server and copies `apps/server/migrations` and `apps/web/dist` into the app; `server` serves
  `apps/web/dist` (or `app/dist` in the image) at runtime.
- **`apps/server` stays one package and one process** (mono-instance is intentional). Its three surfaces are
  visible as folders of `src/`: `rpc/` (the web's RPC), `rest/` (`/api/v1`, OpenAPI, API keys) and `mcp/`
  (`/mcp`); the shared use-cases stay in `handlers/`. The rest is grouped by layer: `auth/`, `db/`,
  `realtime/` (SSE, presence, change events), `platform/` (CORS, health, email, errors, observability),
  `jobs/` (schedulers). `index.ts` composes them.
- **`@notara/shared` stays one package**, with subpath exports (`@notara/shared/api`, `/schema`, `/errors`,
  `/client`, `/field-types`) next to the root barrel. The root import keeps working.
- The Effect UI kit stays in `apps/web/src/ui/` (one consumer).

## Rejected

- **Split `shared` into `domain` / `contracts` / `db`** (the `effect-worker-mono` shape): `shared` has no
  database code and one consumer pair (web, server); three packages would be three `package.json`, three
  builds and three Dockerfile `COPY` blocks for one schema file. Subpath exports give the same import
  clarity at no structural cost.
- **One package per server surface** (`apps/api`, `apps/mcp`, …): breaks the single-process, in-process
  rate-limiter and presence assumption, and forces a second deployable.
- **Keep everything in `packages/`**: the folder said nothing about what runs; a stranger could not tell
  `shared` from `server`.

## Known exception

`apps/server/test/cli-parity.test.ts` imports `apps/cli/src/commands.ts` to prove every REST operation has a
CLI command. It is the one test-only source import between apps: it is what keeps the two in step, so it stays.
