import { ConflictError, NotFoundError, ValidationError } from "@notara/shared";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { ulid } from "ulidx";
import { PAGE_COLS, pageFromRow } from "../db/mappers.js";
import { type Editor, editorColumns } from "./editor.js";

export const listPages = Effect.gen(function* () {
	const sql = yield* SqlClient.SqlClient;
	const rows = yield* sql.unsafe(
		`SELECT ${PAGE_COLS} FROM pages WHERE is_deleted = 0 ORDER BY sort_order ASC`,
	);
	return rows.map(pageFromRow);
});

export const getPage = (id: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const rows = yield* sql.unsafe(
			`SELECT ${PAGE_COLS} FROM pages WHERE id = ? AND is_deleted = 0`,
			[id],
		);
		if (rows.length === 0)
			return yield* new NotFoundError({ resource: "page", id });
		return pageFromRow(rows[0]);
	});

export const createPage = (
	req: { title: string; parentId: string | null },
	editor: Editor,
) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const [by, keyId, keyName] = editorColumns(editor);
		const id = ulid();
		const now = new Date().toISOString();

		const siblingMaxOrder = req.parentId
			? yield* sql`
          SELECT COALESCE(MAX(sort_order), 0) as max_order
          FROM pages WHERE parent_id = ${req.parentId} AND is_deleted = 0
        `
			: yield* sql`
          SELECT COALESCE(MAX(sort_order), 0) as max_order
          FROM pages WHERE parent_id IS NULL AND is_deleted = 0
        `;
		const sortOrder = (Number(siblingMaxOrder[0]?.max_order) || 0) + 1;

		yield* sql`
      INSERT INTO pages (id, title, parent_id, sort_order, created_at, updated_at, updated_by, updated_by_key_id, updated_by_key_name)
      VALUES (${id}, ${req.title}, ${req.parentId}, ${sortOrder}, ${now}, ${now}, ${by}, ${keyId}, ${keyName})
    `;
		const rows = yield* sql.unsafe(
			`SELECT ${PAGE_COLS} FROM pages WHERE id = ?`,
			[id],
		);
		return pageFromRow(rows[0]);
	});

export const updatePage = (
	req: {
		id: string;
		title?: string | null;
		icon?: string | null;
		coverUrl?: string | null;
		isFavorite?: boolean | null;
	},
	editor: Editor,
) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const now = new Date().toISOString();

		const sets: string[] = [
			"updated_at = ?",
			"updated_by = ?",
			"updated_by_key_id = ?",
			"updated_by_key_name = ?",
		];
		const params: unknown[] = [now, ...editorColumns(editor)];
		if (req.title !== undefined && req.title !== null) {
			sets.push("title = ?");
			params.push(req.title);
		}
		if (req.icon !== undefined) {
			sets.push("icon = ?");
			params.push(req.icon);
		}
		if (req.coverUrl !== undefined) {
			sets.push("cover_url = ?");
			params.push(req.coverUrl);
		}
		if (req.isFavorite !== undefined && req.isFavorite !== null) {
			sets.push("is_favorite = ?");
			params.push(req.isFavorite ? 1 : 0);
		}
		params.push(req.id);

		yield* sql.unsafe(
			`UPDATE pages SET ${sets.join(", ")} WHERE id = ? AND is_deleted = 0`,
			params,
		);
		const rows = yield* sql.unsafe(
			`SELECT ${PAGE_COLS} FROM pages WHERE id = ?`,
			[req.id],
		);
		if (rows.length === 0)
			return yield* new NotFoundError({ resource: "page", id: req.id });
		return pageFromRow(rows[0]);
	});

/** Ids of every live descendant of `id`, deepest last. */
const liveDescendants = (id: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const found: string[] = [];
		let frontier = [id];
		while (frontier.length > 0) {
			const rows = yield* sql.unsafe(
				`SELECT id FROM pages WHERE is_deleted = 0 AND parent_id IN (${frontier.map(() => "?").join(",")})`,
				frontier,
			);
			frontier = (rows as ReadonlyArray<{ id: string }>).map((r) => r.id);
			found.push(...frontier);
		}
		return found;
	});

/**
 * Trash a page and everything under it.
 *
 * The subtree has to come along, because it already does on screen: the sidebar
 * builds its tree from parent_id, so a child of a deleted page renders nowhere.
 * Marking only the one row left those descendants live but unreachable, absent
 * from the trash, and — once the sweep purged the parent — pointing at a parent
 * row that no longer existed. See migration 020.
 *
 * Descendants are stamped with this page's id rather than their own, so restore
 * is one flat query and a page someone trashed deliberately beforehand (its
 * `trashed_with` is NULL) is left where they put it.
 */
export const deletePage = (id: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const now = new Date().toISOString();
		const descendants = yield* liveDescendants(id);
		yield* sql`UPDATE pages SET is_deleted = 1, deleted_at = ${now}, updated_at = ${now}, trashed_with = NULL WHERE id = ${id}`;
		if (descendants.length > 0) {
			yield* sql.unsafe(
				`UPDATE pages SET is_deleted = 1, deleted_at = ?, updated_at = ?, trashed_with = ?
         WHERE id IN (${descendants.map(() => "?").join(",")})`,
				[now, now, id, ...descendants],
			);
		}
	});

/** Restore a trashed page, and whatever its deletion swept up with it. Returns
 *  `{ restored: false }` if the id was unknown or the page wasn't in the trash.
 *  Child databases/blocks were never touched by the soft-delete, so they
 *  reappear automatically. */
export const restorePage = (id: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const now = new Date().toISOString();
		const rows = yield* sql`
      UPDATE pages SET is_deleted = 0, deleted_at = NULL, updated_at = ${now}
      WHERE id = ${id} AND is_deleted = 1
      RETURNING id
    `;
		if (rows.length === 0) return { restored: false };
		yield* sql`
      UPDATE pages SET is_deleted = 0, deleted_at = NULL, updated_at = ${now}, trashed_with = NULL
      WHERE trashed_with = ${id}
    `;
		return { restored: true };
	});

export const searchPages = (query: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const rows = yield* sql.unsafe(
			`SELECT p.id, p.title, p.parent_id as "parentId", p.icon,
              p.cover_url as "coverUrl",
              p.sort_order as "sortOrder",
              p.is_deleted as "isDeleted",
              p.is_favorite as "isFavorite",
              p.created_at as "createdAt", p.updated_at as "updatedAt"
       FROM pages p
       JOIN pages_fts fts ON fts.rowid = p.rowid
       WHERE pages_fts MATCH ? AND p.is_deleted = 0
       ORDER BY fts.rank
       LIMIT 50`,
			[query],
		);
		return rows.map(pageFromRow);
	});

/**
 * True when `ancestorId` sits on the parent chain above `pageId`. Walks up one
 * row per level, so the cost is the page's depth, not the size of the tree.
 */
const isAncestorOf = (ancestorId: string, pageId: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const rows = yield* sql`
      WITH RECURSIVE ancestors AS (
        SELECT id, parent_id FROM pages WHERE id = ${pageId}
        UNION
        SELECT p.id, p.parent_id FROM pages p
        INNER JOIN ancestors a ON p.id = a.parent_id
      )
      SELECT 1 FROM ancestors WHERE id = ${ancestorId} LIMIT 1
    `;
		return rows.length > 0;
	});

export const movePage = (
	req: { id: string; parentId: string | null },
	editor: Editor,
) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		if (req.parentId === req.id)
			return yield* new ConflictError({
				message: "Cannot move a page into itself",
			});
		if (req.parentId) {
			if (yield* isAncestorOf(req.id, req.parentId))
				return yield* new ConflictError({
					message: "Cannot move a page into one of its descendants",
				});
		}
		const now = new Date().toISOString();
		const [by, keyId, keyName] = editorColumns(editor);
		yield* sql`
      UPDATE pages SET parent_id = ${req.parentId}, updated_at = ${now},
        updated_by = ${by}, updated_by_key_id = ${keyId}, updated_by_key_name = ${keyName}
      WHERE id = ${req.id} AND is_deleted = 0
    `;
		const rows = yield* sql.unsafe(
			`SELECT ${PAGE_COLS} FROM pages WHERE id = ?`,
			[req.id],
		);
		if (rows.length === 0)
			return yield* new NotFoundError({ resource: "page", id: req.id });
		return pageFromRow(rows[0]);
	});

export const reorderPages = (req: {
	parentId: string | null;
	pageIds: string[];
}) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const parentCondition =
			req.parentId === null
				? sql`parent_id IS NULL`
				: sql`parent_id = ${req.parentId}`;
		const countRow = yield* sql`
      SELECT COUNT(*) as cnt FROM pages
      WHERE id IN ${sql.in(req.pageIds)} AND ${parentCondition} AND is_deleted = 0
    `;
		if (Number(countRow[0].cnt) !== req.pageIds.length) {
			return yield* new ValidationError({
				message: "One or more pages do not belong to this sibling group",
			});
		}
		yield* Effect.all(
			req.pageIds.map(
				(pageId, index) =>
					sql`UPDATE pages SET sort_order = ${index + 1}, updated_at = ${new Date().toISOString()} WHERE id = ${pageId} AND ${parentCondition}`,
			),
		);
		return { reordered: true };
	});
