# @notara/web

The Notara front, written with Effect UI (`effect/ui`, `effect/ui/html`, `effect/ui/kit`). Vite builds it to
`dist/`; the server serves that folder, the nginx image serves it for `docker-compose.yml`, and Electron
packages it.

## Run

```bash
bun run dev:web                         # from the repo root; Vite on :5173
bun run --filter @notara/web build      # → apps/web/dist
bun run --filter @notara/web test       # Vitest (scene tests included)
```

Vite proxies `/api`, `/health`, `/import-notion`, `/llms.txt` and `/attachments` to
`$NOTARA_SERVER` (default `http://localhost:3000`), so run `bun run dev:server` beside it.

## Layout

| Path | Holds |
|------|-------|
| `src/App.ts`, `*Page.ts` | Routes and pages |
| `src/ui/` | The UI kit every screen builds buttons, fields, menus and modals through ([ADR-017](../../docs/adr/017-effectui-ui-kit.md)) |
| `src/components/`, `src/BlockEditor*.ts` | TipTap schema, page-ref menu, block editor |
| `src/lib/` | Pure helpers (filters, formulas, REST client) |
| `src/rpc-client.ts`, `src/*Api.ts` | Calls to the server, typed by `@notara/shared` |
| `src/base.css` | Design tokens and styles ([design system](../../docs/design-system.md)) |
| `public/` | Static files copied verbatim into `dist/` |
| `Dockerfile`, `nginx.conf` | The nginx image used by the root `docker-compose.yml` |

Depends on `@notara/shared` only. Type-check: `bun --bun tsc --noEmit -p apps/web`.
