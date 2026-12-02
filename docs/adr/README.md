# Architecture decision records

Live decisions only: a superseded ADR is deleted (git keeps it), so numbering has gaps. Missing: 002 and 003
(private commercial notes, gitignored), 004 and 010 (superseded by 005 and 011). Every file below is
**Accepted**.

| ADR | Decision |
|-----|----------|
| [001](001-file-attachments.md) | File attachments (images + PDFs) |
| [005](005-agpl.md) | Relicense to AGPL-3.0-or-later (supersedes 004) |
| [006](006-attachment-access.md) | Attachment access follows page access |
| [007](007-acl-nearest-override.md) | Page ACLs: nearest-ancestor override, not union inheritance |
| [008](008-relations-not-permissions.md) | Authorization speaks relations, not `domain:action` permissions |
| [009](009-etabli-ui-direction.md) | Établi: the working surface, and the database on a phone |
| [011](011-effect-4-lts.md) | Effect 4 LTS everywhere, CLI on `effect/cli` (supersedes 010) |
| [012](012-key-subtree-scope.md) | An API key may be limited to a page subtree |
| [013](013-sqlite-foreign-keys-on.md) | SQLite foreign keys are enforced |
| [014](014-updated-by.md) | Last editor is a column, not a versions table |
| [015](015-audit-log.md) | Audit log of API-key writes (append-only table) |
| [015](015-change-events-sse.md) | Change events: an SSE stream generated from the operation table |
| [016](016-block-nesting.md) | Block nesting is `parent_id` over a flat, depth-first list |
| [017](017-effectui-ui-kit.md) | Effect UI screens build buttons and fields through `src/ui` |
| [018](018-effectui-workspace-context.md) | Effect UI reads the workspace through `WorkspaceContext` |
| [019](019-monorepo-layout.md) | Monorepo layout: `apps/` + `packages/`, one-way dependencies |

Two files carry the number 015 (the audit log and change events were written in parallel). Not renumbered here: both are
cited by that number.
