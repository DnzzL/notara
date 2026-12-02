# Notara — Development

Back to the [README](../README.md). Layout and dependency rules: [ADR-019](adr/019-monorepo-layout.md).

**Prerequisites:** [Bun](https://bun.sh) 1.4 (`devenv shell` provides it plus the other tools; see `devenv.nix`).

## Run from source

```bash
git clone https://github.com/dnzzl/notara
cd notara
bun install --frozen-lockfile --ignore-scripts
bun run setup   # registers git hooks — see CONTRIBUTING.md

# Terminal 1 — API on :3000
echo 'BETTER_AUTH_SECRET=any-random-string-for-dev' > .env
bun run dev:server
# Terminal 2 — front on :5173 (proxies /api to :3000)
bun run dev:web
```

Open `http://localhost:5173`. Data lives in `.data/` at the repo root. `dev:server` and `dev:web` build
`@notara/shared` first (apps import its compiled `dist/`); after editing `packages/shared/src`, run
`bun run build:shared` again.

Desktop: `bun run dev:desktop` starts Electron on the server source (needs `bun install` to have fetched Electron).

## Build

```bash
bun run build                                   # shared, then server + web + cli
BETTER_AUTH_SECRET=dev bun apps/server/dist/index.js   # serves apps/web/dist on :3000
bun run build:desktop                           # packaged macOS app
```

## Check

```bash
bun test apps/server/test                    # server (not bare `bun test`: it picks up the Playwright specs)
bun run --filter @notara/web test            # front (Vitest)
bun run --filter @notara/shared test         # shared (Vitest)
bun test apps/cli/test && bun test apps/desktop/test
bun run typecheck                            # tsc per package; bun run typecheck:tests for tests + e2e
bun run lint                                 # Biome
bun run check-bundle-size                    # builds the front, compares sizes
bun run pre-merge                            # all of the above that CI runs
bunx playwright test                         # E2E (starts server + Vite itself)
```

Visual baselines come from CI's container, never a dev machine: regenerate with

```bash
docker run --rm -v "$PWD":/w -v /w/node_modules -w /w mcr.microsoft.com/playwright:v<@playwright/test version>-noble \
  sh -c "npm i -g bun && bun install --frozen-lockfile --ignore-scripts && bun run --filter @notara/shared build && bunx playwright test --update-snapshots"
```

## Where things go

- A new API operation: add it to the operation table in `apps/server/src/rest/operations.ts` (REST, OpenAPI, MCP and
  the CLI parity test read it), the use-case in `apps/server/src/handlers/`, and the RPC method if the web needs it
  (`packages/shared/src/api.ts` + `apps/server/src/rpc/handlers.ts`).
- A new screen: `apps/web/src`, built through the kit in `apps/web/src/ui/`.
- Dependencies: `web` and `server` import `packages/shared`; `cli` only calls the server over HTTP. No app imports another app's source (build/runtime artifact edges: see ADR-019).
