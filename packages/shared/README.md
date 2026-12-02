# @notara/shared

The contract between the front and the server: Effect schemas for every entity, the RPC definition, typed API
errors and the field-type catalogue. Pure code, no I/O. It sits at the bottom of the dependency graph: it imports
no other workspace.

| Import | Holds |
|--------|-------|
| `@notara/shared` | Everything below, re-exported |
| `@notara/shared/schema` | Entity schemas (pages, blocks, databases, ACL subjects) and bounded string types |
| `@notara/shared/api` | The `AppRpc` definition |
| `@notara/shared/errors` | Typed failures (`AuthError`, …) carried across the wire |
| `@notara/shared/client` | Client helpers over the RPC definition |
| `@notara/shared/field-types` | Database field types and their rules |

Consumers import the **built** output: run `bun run build:shared` after editing `src/` (the root scripts do it for you).

```bash
bun run --filter @notara/shared build
bun run --filter @notara/shared test     # Vitest + fast-check
```
