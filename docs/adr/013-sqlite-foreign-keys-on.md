# ADR-013: SQLite foreign keys are enforced

**Status:** Accepted
**Date:** 2026-11-11
**Scope:** Every SQLite connection (platform.db, workspace DBs) and the upgrade path for existing data.

## Decision

`PRAGMA foreign_keys = ON` on every connection. The pragma is per-connection and a no-op inside a
transaction, so it is set where connections are opened:

- `applyMigrations` (`db/platform-db.ts`): after the last migration, on the connection the caller keeps
  (platform.db, and the test DBs that reuse it).
- `makeSqliteLayer` (`db/db.ts`): the workspace SQL client, which owns one connection per layer.

Migrations still run with the pragma OFF (table rebuilds would otherwise cascade-delete).

Before the pragma goes on, `checkForeignKeys` runs `PRAGMA foreign_key_check` and logs one count per
violated FK (`blocks.page_id -> pages: 3`). It then deletes orphans, in one transaction, only when
the parent is gone **and** the row is unreachable: the FK is `ON DELETE CASCADE` (enforcement would
have deleted it) and no surviving row points at it.

**Amendment (NO-48): lossless repairs are automatic.** Two dangling links are set to `NULL` instead of
refusing, in the same transaction, never deleting a row:

| FK | Action | Why safe |
|----|--------|----------|
| `pages.parent_id -> pages` | `parent_id = NULL` | page surfaces at the root; the FK is already `ON DELETE SET NULL`, so enforcement would have done the same |
| `database_records.page_id -> pages` | `page_id = NULL` | the record keeps its title and values; same as `purgePage`, which unlinks a record's backing page |

The repair is logged as one JSON line (`msg: "foreignKeyRepair"`, per-FK `count` and up to 20 `ids`),
once: the next boot finds nothing. Anything else (a no-action FK such as view → field, or a survivor
referencing a cascade orphan) rolls everything back, repairs included, and throws with the counts: the
operator decides.

No-action FKs (view → field, field → relation target db, record → backing page) now bite: purge and
`deleteField` null or delete those references explicitly, leaf-to-root.

## Rejected

Keep the pragma OFF and delete children by hand (status quo). The schema promises cascades that never
fire, every new hard-delete must re-derive the child list, and a forgotten child leaves orphans no one
can see or delete (NOT-141). Rejected because the one-time cost is the orphan check above.

Keep refusing on non-cascade orphans (original decision). Rejected after a prod incident: 91 pages
with a deleted parent and 2 records with a purged page made the whole workspace unusable ("Could not
load pages") over links that are harmless to null.

## Consequences

- An instance with other non-cascade orphans (e.g. a view whose `group_by_field_id` points at nothing)
  refuses to boot that database until it is fixed by hand. The error names the FK and the count.
- Each boot runs one `foreign_key_check` per database: O(rows), run once per open.
