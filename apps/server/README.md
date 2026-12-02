# @notara/server

The one deployable: a Bun + Effect HTTP server holding everything — web RPC, REST, MCP, auth, SQLite. It runs as a
single instance on purpose (in-process rate limiter and presence).

## Run

```bash
BETTER_AUTH_SECRET=dev bun run dev:server          # from the repo root; :3000, data in .data/
bun run --filter @notara/server build              # tsc → apps/server/dist
bun test apps/server/test                          # unit + integration tests
bun run db:migrate                                 # apply migrations only
```

Every setting is in [docs/configuration.md](../../docs/configuration.md).

## Three surfaces, one process

| Folder | Surface | Callers |
|--------|---------|---------|
| `src/rpc/` | Effect RPC at `/api` | `apps/web` |
| `src/rest/` | REST `/api/v1`, OpenAPI, `/llms.txt`, API keys and scopes | `apps/cli`, scripts, agents |
| `src/mcp/` | MCP at `/mcp` | agents |

All three call the use-cases in `src/handlers/`; the REST operation table (`src/rest/operations.ts`) is the
single source for REST routes, OpenAPI, MCP tools and the CLI parity test.

## Other folders

| Folder | Holds |
|--------|-------|
| `src/index.ts` | Composition root: layers, routes, static front, boot |
| `src/auth/` | Better Auth, `CurrentUser`, ACL and policies, `withAuthedWorkspace` (the chokepoint) |
| `src/db/` | SQLite layers (platform DB + one DB per workspace), migrations runner, row mappers |
| `src/realtime/` | SSE channel, presence, change events |
| `src/platform/` | CORS and rate limit, `/health`, email, HTTP errors, PostHog, demo mode |
| `src/jobs/` | Backup scheduler, trash sweeper |
| `src/backup/`, `src/import/`, `src/export/`, `src/templates/` | Data in and out |
| `migrations/` | SQL migrations; a released one never changes |

Depends on `@notara/shared` only. `Dockerfile` here is the lean server-only image used by `docker-compose.yml`;
the root `Dockerfile` is the production image (server + front).
