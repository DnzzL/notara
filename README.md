<div align="center">
<img src="apps/web/public/pwa-512x512.png" width="80" height="80" alt="Notara" />

# Notara

**The notes app you actually own.**

![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-2B4DFF)
![Self-hosted](https://img.shields.io/badge/self--hosted-one%20SQLite%20file-blue)
</div>

- **Minimalist** — a Notion you own: block editor, inline databases, real-time collaboration, few features done well.
- **Self-host in one command** — `docker compose -f compose.https.yml up -d` gives you HTTPS and one SQLite file. Free, AGPL-3.0-or-later.
- **Agent-ready** — the `notara` CLI, a REST API (OpenAPI) and an MCP server, with scoped read/write API keys.

<div align="center">
<img src="docs/screenshots/notara-hero.gif" width="640" alt="A Notara page created from a template, then edited live by an agent over the API" />

**[Try the live demo →](https://demo.notara.legrand.sh)** — no signup, throwaway
workspace, deleted automatically.
</div>

## Quick start

```bash
git clone https://github.com/dnzzl/notara && cd notara
cp .env.example .env   # set DOMAIN=notes.example.com and BETTER_AUTH_SECRET (openssl rand -hex 32)
docker compose -f compose.https.yml up -d
```

Point your domain's DNS at the VM (ports 80 and 443 open); Caddy handles HTTPS. Open
`https://notes.example.com` and create your account. Details in
[Docker Compose](#docker-compose-https-included); other ways to run it under
[Other ways to install](#other-ways-to-install); every setting in
[docs/configuration.md](docs/configuration.md).

I built and maintain Notara alone, on purpose, so the feature list is deliberately short
([me](https://thomas.legrand.sh)).

## Features

| | |
|---|---|
| **Minimalist** | A Notion you own: few features, done well |
| **Self-host in one command** | One command ([Quick start](#quick-start)); free, AGPL-3.0-or-later, no licence key |
| **Agent-ready** | Pages, blocks, databases, records, search and trash from the `notara` CLI, the REST API (OpenAPI) or an MCP server at `/mcp`; read/write-scoped API keys |
| **Block editor** | Paragraphs, headings, todos, code, toggles, callouts, images, PDFs and more |
| **Inline databases** | Table and board views with fields, relations and custom views |
| **Real-time collaboration** | Invite by email or link, see who's on the page, edit together |
| **Full-text search** | Across page titles and block content |
| **Trash & restore** | Soft-delete anything; restore in a click, auto-purge after your retention window |
| **Import / Export** | Notion Markdown and CSV in; export back out anytime |
| **S3 backups** | Optional scheduled backups to any S3-compatible bucket |
| **Desktop app** | Native Electron app for macOS — plus the web client |
| **Own your data** | One SQLite file per workspace, on infrastructure you control |

## What it looks like

Write in blocks — markdown as you type, todos, callouts, code:

![The Notara editor](docs/screenshots/editor.png)

Put a database on any page, with typed fields and per-view filters and sorts:

![An inline database in table view](docs/screenshots/database-table.png)

The same records as a board, grouped by any select field:

![The same database in board view](docs/screenshots/database-board.png)

## Self-host

Notara is a **single container** with no external services — one SQLite file on a mounted
volume is the whole database. The published image is built by GitHub Actions from the
source in this repo and carries a [build provenance
attestation](https://docs.github.com/actions/security-guides/using-artifact-attestations),
so you can verify it came from this commit rather than trusting it blindly:

```bash
gh attestation verify oci://ghcr.io/dnzzl/notara:latest --owner dnzzl
```

Prefer to build it yourself? Every method below does exactly that.

> **It runs as one instance, on purpose.** The rate limiter and presence state live
> in-process. Run a single container behind your reverse proxy and scale *up* (a bigger
> box), not *out*. A $5 VM is plenty to start.

### Docker Compose (HTTPS included)

One VM, one domain, one command. Point your domain's DNS at the VM and open ports 80 and
443. [Caddy](https://caddyserver.com) fetches and renews the TLS certificate by itself.

```bash
git clone https://github.com/dnzzl/notara
cd notara
cp .env.example .env
# in .env set DOMAIN=notes.example.com and BETTER_AUTH_SECRET (openssl rand -hex 32)
docker compose -f compose.https.yml up -d
```

The default `docker-compose.yml` is for platforms that bring their own proxy (Dokploy, Coolify, Portainer).

Open `https://notes.example.com` and create your account. Data lives in the `notara-data` volume (`/data`), local backups in `notara-backups`
(`/backups`, see [Backups](#upgrade-backup-and-restore)). To build from source
instead of pulling the published image: `docker compose -f compose.https.yml up -d --build`.

Upgrading from the older compose file (services `server` + `app`)? `compose.https.yml` is one `notara`
service plus `caddy`: run `docker compose -f compose.https.yml up -d --remove-orphans`. Data in `notara-data` is kept.

Trying it locally? `DOMAIN=localhost` makes Caddy use its own internal CA: `curl -k https://localhost/health`.

### Other ways to install

Plain Docker or Podman, a systemd Quadlet unit, or Fly.io. Same image, same one SQLite file.

#### Docker / Podman (plain)

Prebuilt image, one command:

```bash
docker run -d --name notara -p 3000:3000 -v notara-data:/data -e BETTER_AUTH_SECRET="$(openssl rand -base64 32)" ghcr.io/dnzzl/notara:latest
```

Open `http://localhost:3000` and create your account; your data lives in the `notara-data`
volume at `/data`. Or build it yourself — Docker and Podman work the same, swap `docker`
for `podman` if that's your world:

```bash
podman build -t notara .
podman run -d --name notara -p 3000:3000 \
  -v notara-data:/data \
  -e DATA_DIR=/data \
  -e BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
  notara
```

#### Podman Quadlet (systemd)

For a rootless, boot-persistent install managed by systemd. Build the image first
(`podman build -t notara .`), store the auth secret, then drop a `.container` unit in the
Quadlet directory:

```ini
# ~/.config/containers/systemd/notara.container   (rootless)
# /etc/containers/systemd/notara.container         (system-wide)
[Unit]
Description=Notara
After=network-online.target
Wants=network-online.target

[Container]
Image=localhost/notara:latest
PublishPort=3000:3000
Volume=notara-data:/data
Environment=DATA_DIR=/data
Environment=BASE_URL=https://notes.example.com
Environment=TRUSTED_ORIGINS=https://notes.example.com
Secret=notara-auth-secret,type=env,target=BETTER_AUTH_SECRET

[Service]
Restart=always

[Install]
WantedBy=default.target
```

Then generate the secret, let systemd pick up the unit, and start it:

```bash
podman secret create notara-auth-secret <(openssl rand -base64 32)
systemctl --user daemon-reload
systemctl --user start notara
loginctl enable-linger "$USER"   # keep it running after you log out
```

Quadlet turns the `.container` file into a real `notara.service` — `systemctl --user
status notara`, `journalctl --user -u notara`, and auto-restart all work as usual. Drop the
`--user` flags for a system-wide unit.

#### Fly.io

```bash
fly launch --no-deploy                       # detects the Dockerfile
fly volume create notara_data --size 1       # persistent SQLite storage
# in fly.toml: mount the volume at /data and set DATA_DIR=/data
fly secrets set BETTER_AUTH_SECRET=$(openssl rand -base64 32)
fly deploy
```

### Upgrade, backup and restore

Everything lives in `/data` (`platform.db`, `workspaces/*.db`, `attachments/`). A backup is
one zip of exactly that. These steps are exercised end to end by
`apps/server/test/upgrade-restore.test.ts`.

**Pick a backup target.** Admin = an email listed in `ADMIN_EMAILS`.

| Target | Set | Notes |
|--------|-----|-------|
| Local filesystem | `BACKUP_DIR=/backups` | Mount `/backups` from **outside** the `/data` volume, e.g. `-v /srv/notara-backups:/backups`. Wins over S3 if both are set. |
| S3-compatible | `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, optional `S3_REGION`, `S3_ENDPOINT`, `S3_PREFIX` | Or in the workspace menu → **Settings → Backups** (S3 only). |

With Docker Compose, the file only forwards the variables it lists. `compose.https.yml` already sets
`BACKUP_DIR=/backups` with its own volume, and a local target wins over S3; to back up to S3
instead, set `BACKUP_DIR=` (empty) and the `S3_*` variables in `.env`; for `S3_PREFIX`, add it to `environment:`.
The default `docker-compose.yml` has no backup target: add `BACKUP_DIR` (and `S3_PREFIX`) to
`environment:` and the `/backups` volume yourself.

**Back up.** `POST /api/backup/trigger` as an admin (the Settings → Backups → **Backup
Now** button does the same, S3 only). Scheduled backups and retention (`S3_KEEP_LAST`) use
the same target.

```bash
# $SESSION: your session cookie, copied from the browser's dev tools after signing in
# as an admin (e.g. "better-auth.session_token=…").
curl -X POST -H "Cookie: $SESSION" http://localhost:3000/api/backup/trigger
```

**Upgrade.** Take a backup, then replace the container. Pending migrations run on boot;
`/health` answers 200 once the database is open.

```bash
# Prebuilt image
docker pull ghcr.io/dnzzl/notara:latest        # or pin a tag, e.g. :0.1.4
docker rm -f notara && docker run -d --restart unless-stopped --name notara …   # same flags as before
# Compose (builds from source; HTTPS install)
git pull && docker compose -f compose.https.yml up -d --build
# Compose (default file, e.g. Dokploy): redeploy from your platform
# Quadlet (local build)
git pull && podman build -t notara . && systemctl --user restart notara
```

**Releasing (maintainers).** After tagging a new minor (`v0.N.0`), add its fixture: `mkdir -p apps/server/test/fixtures/<tag> && git archive <tag>
apps/server/migrations | tar -x -C apps/server/test/fixtures/<tag> --strip-components=2`.
`upgrade-restore.test.ts` upgrades every `fixtures/v*` directory; released migrations must never change.

**Roll back.** Migrations only move forward, so an older image may not open a migrated
database. Go back to the backup taken before the upgrade:

1. Stop the new container; start the **previous tag** on an empty `/data` volume (same
   `BETTER_AUTH_SECRET`, `ADMIN_EMAILS` and backup target settings).
2. Create an admin account on that fresh instance.
3. Restore (below), picking the backup taken before the upgrade.

**Restore.** As an admin, list the backups, then restore one by its key (copy it exactly
from the list; S3 keys carry your prefix, e.g. `backups/backup-….zip`). In the UI, with S3:
workspace menu → **Settings → Backups → Restore from backup**.

```bash
curl -H "Cookie: $SESSION" http://localhost:3000/api/backup/list           # keys, newest first
curl -H "Cookie: $SESSION" -H 'Content-Type: application/json' \
  -d '{"key":"backup-2026-01-01T00-00-00-000Z.zip"}' \
  http://localhost:3000/api/backup/restore
```

Restore first snapshots the current state (a new backup in the same target), then
overwrites `platform.db`, every workspace database and `attachments/`, and **exits the
process with code 0**. Your orchestrator restarts it (`restart: unless-stopped` in the
Compose file, `Restart=always` in the Quadlet unit, `--restart unless-stopped` for plain
`docker run`). Accounts, sessions and passwords come from the backup too.

## The notara toolchain

Notara is scriptable end to end — the app is one way in, not the only one.

**`notara` — the CLI.** The scriptable client over the REST API. Install from JSR
(`npx jsr add @notara/cli`), or without Bun: download `notara-<os>-<arch>` (darwin or
linux, arm64 or x64) and `SHA256SUMS` from the latest
[release](https://github.com/dnzzl/notara/releases), check with `sha256sum -c SHA256SUMS
--ignore-missing` (`shasum -a 256 -c` on macOS) and `chmod +x notara-*`, then rename it `notara` onto your `PATH`. On macOS, download with
`curl` or `gh release download` (a browser adds a quarantine flag the unsigned binary trips on;
`xattr -d com.apple.quarantine notara-*` clears it). Then pipe your wiki
into anything:

```bash
notara pages list --json | jq '.title'
```

**The REST API.** A documented HTTP API at `/api/v1` — read, write, search, manage. Built
for automation and CI. Interactive docs at `GET /api/docs`, OpenAPI at
`GET /api/v1/openapi.json`; `/api/v1` is frozen and additive-only, see [docs/api-policy.md](docs/api-policy.md). Generate a key in the sidebar → **API keys** and pass it as
`Authorization: Bearer ntr_…`:

```bash
curl https://notes.example.com/api/v1/workspaces/<workspaceId>/pages \
  -H "Authorization: Bearer ntr_your_key_here"
```

**The MCP server.** Agents connect over Streamable HTTP at `/mcp` with the same
`Authorization: Bearer ntr_…` key. Each typed API operation is one tool, checked against the
same permissions as REST; a read-only key sees the read tools only. Supports MCP protocol
versions `2025-06-18`, `2025-11-25` (sessions) and the stateless `2026-07-28` flow. Setup for
Claude Code and Cursor: the `/agents` page; machine-readable index: `/llms.txt`.

```bash
claude mcp add --transport http notara https://notes.example.com/mcp \
  --header "Authorization: Bearer ntr_your_key_here"
```

**The desktop app.** Native macOS Electron build — lives in your dock, works offline,
syncs to your server.

## Build and run from source

**Prerequisites:** [Bun](https://bun.sh) ≥ 1.4 (runtime and package manager; nothing else is needed to run it).

```bash
git clone https://github.com/dnzzl/notara && cd notara
bun install --frozen-lockfile --ignore-scripts
bun run build                                  # shared → server, web and cli
BETTER_AUTH_SECRET="$(openssl rand -hex 32)" bun apps/server/dist/index.js
```

The server listens on `http://localhost:3000` and serves the built front from `apps/web/dist`
(`curl http://localhost:3000/health` → `ok`). Data goes to `.data/` at the repo root.

For hot reload, run the API and the Vite dev server side by side (`BETTER_AUTH_SECRET` in a `.env` at the repo root):

```bash
bun run dev:server   # terminal 1 — API on :3000
bun run dev:web      # terminal 2 — front on :5173
```

More in [docs/development.md](docs/development.md).

## What is inside

| Path | Package | What it is |
|------|---------|------------|
| [`apps/web`](apps/web) | `@notara/web` | The front: Effect UI (`effect/ui`) on Vite, Tailwind v4, TipTap. Shipped by the Docker image, CI and Electron |
| [`apps/server`](apps/server) | `@notara/server` | The one deployable: Bun + Effect HTTP server. RPC for the web, REST `/api/v1`, MCP `/mcp`, Better Auth, SQLite |
| [`apps/cli`](apps/cli) | `@notara/cli` | The `notara` CLI over the REST API; published on JSR |
| [`apps/desktop`](apps/desktop) | `@notara/desktop` | Electron shell for macOS: bundles the server and the built front |
| [`packages/shared`](packages/shared) | `@notara/shared` | The contract: wire schemas, RPC definition, typed errors (subpath exports) |

## Architecture

Dependencies go one way. `packages/shared` is the bottom; apps sit above it and never import each other
(see [ADR-019](docs/adr/019-monorepo-layout.md)).

```
        apps/web          apps/cli          apps/desktop
        (browser)       (REST client)      (Electron shell)
            │                 │                   │ spawns
            │ RPC             │ REST + MCP        ▼
            ▼                 ▼             apps/server (bundled)
        ┌───────────────────────────────────────────┐
        │ apps/server — one process                 │
        │   rpc/  rest/  mcp/  →  handlers/ (use-cases)
        │   auth/  db/  realtime/  platform/  jobs/ │
        └───────────────────────────────────────────┘
                   ▲ imports (types, schemas, errors)
                   │
              packages/shared
```

`apps/web` and `apps/server` both import `@notara/shared`; `apps/cli` and `apps/desktop` import nothing from
the other apps. The server is deliberately a single instance (in-process rate limiter and presence).

## Project tree

```
notara/
├── apps/
│   ├── web/                 Effect UI front (src/, public/, vite.config.ts, nginx.conf, Dockerfile)
│   ├── server/
│   │   ├── src/
│   │   │   ├── index.ts     composition root: layers, routes, boot
│   │   │   ├── rpc/         RPC surface of the web (handlers.ts)
│   │   │   ├── rest/        REST /api/v1: operation table, routes, OpenAPI, API keys, scopes
│   │   │   ├── mcp/         MCP server at /mcp
│   │   │   ├── handlers/    use-cases shared by the three surfaces
│   │   │   ├── auth/        Better Auth, principal, ACL, policies, withAuthedWorkspace
│   │   │   ├── db/          SQLite layers, migrations runner, row mappers
│   │   │   ├── realtime/    SSE channel, presence, change events
│   │   │   ├── platform/    CORS/rate limit, health, email, errors, observability, demo mode
│   │   │   ├── jobs/        backup scheduler, trash sweeper
│   │   │   ├── backup/ import/ export/ templates/
│   │   ├── migrations/      SQL migrations (never edit a released one)
│   │   └── test/            bun tests, fixtures, OpenAPI snapshot
│   ├── cli/                 `notara` CLI (src/, jsr.json)
│   └── desktop/             Electron main.js, builder config in package.json
├── packages/
│   └── shared/              src/{api,client,errors,field-types,schema}.ts
├── e2e/                     Playwright specs (run against the built stack)
├── scripts/                 bundle size, coverage, Electron packaging, pre-commit
├── tools/                   hero-video (Remotion), visual-diff — outside the workspaces
├── docs/                    configuration, development, design system, API policy, ADRs
├── Dockerfile               the production image (CD builds it from main)
├── docker-compose.yml       server + nginx front, for platforms with their own proxy
├── compose.https.yml        one container + Caddy with automatic HTTPS
├── tsconfig.base.json       shared compiler options, extended by each package
└── package.json             workspaces: apps/*, packages/*
```

## Scripts

Run from the repo root.

| Script | What it does |
|--------|--------------|
| `bun run build:shared` | Compiles `@notara/shared` (apps consume its `dist/`) |
| `bun run build` | `build:shared`, then builds every workspace except the desktop app |
| `bun run dev:server` / `dev:web` / `dev:desktop` | Dev servers (each builds shared first) |
| `bun run build:desktop` | Server + web + Electron package (macOS target) |
| `bun run db:migrate` | Applies server migrations |
| `bun run test` | Runs every workspace's own `test` script |
| `bun run typecheck` / `typecheck:tests` | `tsc --noEmit` per package / for tests and e2e |
| `bun run lint` / `fmt` | Biome check / write |
| `bun run lint:effect` | Effect language-service diagnostics |
| `bun run check-bundle-size` | Builds the front and compares to `.github/bundle-sizes.json` |
| `bun run coverage` | Coverage thresholds from `.github/coverage-thresholds.yml` |
| `bun run quickcheck` / `pre-merge` | Type-check + tests / everything CI runs |
| `bun run setup` | Registers the git hooks |

## Tech stack

| Layer | Choice |
|-------|--------|
| Runtime, package manager | Bun 1.4 (workspaces) |
| Language | TypeScript 7 |
| Core library | Effect 4.2 (`effect`, `@effect/platform-node`, `@effect/sql-sqlite-bun`) |
| Front | Effect UI (`effect/ui`), React 19 as editor host, TipTap 2.11, Vite 8, Tailwind CSS v4 |
| API | Effect RPC (web) · REST + OpenAPI · MCP, all over one HTTP server |
| Auth | Better Auth 1.6 (email, Google); API keys are Notara's own (`rest/auth.ts`) |
| Database | SQLite via `bun:sqlite` — one platform DB plus one file per workspace |
| Tests | `bun test` (server, cli, desktop), Vitest (web, shared), Playwright (e2e) |
| Lint / format | Biome 2.5 |
| Desktop | Electron 33 + electron-builder |
| Deploy | One Docker image, Caddy or nginx in front |

## More docs

- [Configuration reference](docs/configuration.md) — environment variables, reverse proxy, data directory layout
- [Development](docs/development.md) — run from source, build, test
- [Design system](docs/design-system.md) — tokens, primitives, the Effect UI kit
- [API policy](docs/api-policy.md) — what `/api/v1` promises
- [Architecture decisions](docs/adr/README.md) — the live ADRs
- Per app: [web](apps/web/README.md) · [server](apps/server/README.md) · [cli](apps/cli/README.md) · [desktop](apps/desktop/README.md) · [shared](packages/shared/README.md)

## License

Notara is free software under the [GNU Affero General Public License v3.0 or later](./LICENSE).

- **Free to run, study, modify, and redistribute** — personal, internal business, or commercial.
- **Copyleft, including over a network:** if you modify Notara and let other people use it
  over a network, those users are entitled to your modified source.
- **No license key, no seat limit, no subscription**, and no paid tier to be upsold to.

Releases up to and including `v0.1.2` shipped under FSL-1.1-ALv2; everything from `v0.1.3`
on is AGPL-3.0-or-later. See [ADR-005](./docs/adr/005-agpl.md) for why.

## Contributing & bugs

Found a bug? Open an issue with the [Bug report](https://github.com/dnzzl/notara/issues/new?template=bug_report.yml)
template — version/commit, deployment, browser + OS, expected vs actual, steps, logs
(secrets redacted).

Bug fixes and docs PRs are welcome directly. **New features need a
[feature issue](https://github.com/dnzzl/notara/issues/new?template=feature_request.yml)
that I've approved before you build** — I'm one person, and I'd rather you didn't sink a
weekend into a PR I can't take. Contributions ship under AGPL-3.0-or-later; the full policy is
in [CONTRIBUTING.md](./CONTRIBUTING.md). Be kind; assume good intent.

> **Security vulnerabilities:** email **legrand.thomas5@hotmail.fr** — never a public issue.

---

<div align="center">
<sub>Built by <a href="https://thomas.legrand.sh">Thomas Legrand</a> · <a href="https://github.com/dnzzl">@dnzzl</a></sub>
</div>
