import { Backlink, NotFoundError, ValidationError } from "@notara/shared";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { ulid } from "ulidx";
import { BLOCK_COLS, blockFromRow } from "../db/mappers.js";
import { type Editor, editorColumns } from "./editor.js";

/**
 * THE BLOCK CONTENT CONTRACT — one shape, both API surfaces.
 *
 * A block's content is **a string**, and how to read it depends on the block's
 * type. Text-bearing blocks (paragraph, headings, lists, todo, quote, code,
 * toggle, callout) hold HTML, because a TipTap editor produces and consumes
 * HTML. Structured blocks (image, pdf, file, pageLink, database, viewReference,
 * people) hold JSON.
 *
 * This used to be decided in the REST adapter rather than here, and it decided
 * differently: it ran `JSON.parse` on the way out and fell back to the raw
 * string when that failed. So REST returned an object for an image and a string
 * for a paragraph, while RPC returned the string either way — one module, two
 * contracts, chosen by which door the caller came through.
 *
 * The OpenAPI document then described a third thing that was true of neither:
 * `{ "text": "…" }` for every text block. Nobody could have written a correct
 * client against it, and the write path's object-to-JSON coercion meant anyone
 * who tried stored `{"text":"hi"}` where the editor expects `<p>hi</p>` — a
 * block that renders blank. That coercion is gone: a non-string content is now
 * refused with a message saying what to send, rather than accepted and quietly
 * corrupted.
 *
 * This constant states the contract in words a caller can act on; the API
 * documents `content` with it, and its input Schema refuses a non-string.
 */
export const CONTENT_CONTRACT =
	'Block content must be a string. Text blocks hold HTML (e.g. "<p>Hello</p>"); ' +
	"image, pdf, file, pageLink, database, viewReference and people blocks hold a " +
	'JSON string (e.g. "{\\"url\\":\\"/attachments/x.png\\"}").';

export const getBlockPageId = (id: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const rows = yield* sql<{ page_id: string }>`
      SELECT page_id FROM blocks WHERE id = ${id}
    `;
		return rows[0]?.page_id ?? null;
	});

export const listBlocks = (pageId: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		return yield* sql
			.unsafe(
				`SELECT ${BLOCK_COLS} FROM blocks WHERE page_id = ? ORDER BY "index" ASC`,
				[pageId],
			)
			.pipe(Effect.map((rows) => rows.map(blockFromRow)));
	});

/**
 * A caller-supplied block id is honoured only if it is a well-formed ULID.
 * Anything else gets a fresh one rather than an error: the id is a convenience
 * for the client (see the RPC payload), not a field worth failing a write over.
 */
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** A block edit is a page edit: the page header names whoever touched it last. */
const stampPage = (pageId: string, editor: Editor) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const [by, keyId, keyName] = editorColumns(editor);
		yield* sql`UPDATE pages SET updated_by = ${by}, updated_by_key_id = ${keyId}, updated_by_key_name = ${keyName} WHERE id = ${pageId}`;
	});

export const createBlock = (
	req: {
		pageId: string;
		type: string;
		content: string;
		index: number;
		parentId: string | null;
		id?: string | undefined;
	},
	editor: Editor,
) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const [by, keyId, keyName] = editorColumns(editor);
		return yield* sql.withTransaction(
			Effect.gen(function* () {
				const id = req.id && ULID_RE.test(req.id) ? req.id : ulid();
				// Shift later blocks down so the new block lands at exactly req.index
				// without colliding.
				yield* sql`
        UPDATE blocks SET "index" = "index" + 1
        WHERE page_id = ${req.pageId} AND "index" >= ${req.index}
      `;
				const rows = yield* sql`
        INSERT INTO blocks (id, page_id, type, content, "index", parent_id, updated_by, updated_by_key_id, updated_by_key_name)
        VALUES (${id}, ${req.pageId}, ${req.type}, ${req.content}, ${req.index}, ${req.parentId}, ${by}, ${keyId}, ${keyName})
        RETURNING ${sql.unsafe(BLOCK_COLS)}
      `;
				yield* stampPage(req.pageId, editor);
				return blockFromRow(rows[0]);
			}),
		);
	});

export const updateBlock = (
	req: {
		id: string;
		content: string;
		type?: string;
	},
	editor: Editor,
) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const [by, keyId, keyName] = editorColumns(editor);
		return yield* sql.withTransaction(
			Effect.gen(function* () {
				const rows = yield* req.type
					? sql`
        UPDATE blocks SET content = ${req.content}, type = ${req.type}, updated_by = ${by}, updated_by_key_id = ${keyId}, updated_by_key_name = ${keyName} WHERE id = ${req.id}
        RETURNING ${sql.unsafe(BLOCK_COLS)}
      `
					: sql`
        UPDATE blocks SET content = ${req.content}, updated_by = ${by}, updated_by_key_id = ${keyId}, updated_by_key_name = ${keyName} WHERE id = ${req.id}
        RETURNING ${sql.unsafe(BLOCK_COLS)}
      `;
				if (rows.length === 0)
					return yield* new NotFoundError({ resource: "block", id: req.id });
				yield* stampPage(rows[0].pageId as string, editor);
				return blockFromRow(rows[0]);
			}),
		);
	});

export const deleteBlock = (id: string, editor: Editor) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const pageId = yield* getBlockPageId(id);
		yield* sql`DELETE FROM blocks WHERE id = ${id}`;
		if (pageId) yield* stampPage(pageId, editor);
	});

export const reorderBlocks = (pageId: string, blockIds: string[]) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		return yield* sql.withTransaction(
			Effect.gen(function* () {
				for (let i = 0; i < blockIds.length; i++) {
					yield* sql`UPDATE blocks SET "index" = ${i} WHERE id = ${blockIds[i]} AND page_id = ${pageId}`;
				}
				const rows = yield* sql.unsafe(
					`SELECT ${BLOCK_COLS} FROM blocks WHERE page_id = ? ORDER BY "index" ASC`,
					[pageId],
				);
				return rows.map(blockFromRow);
			}),
		);
	});

/**
 * Nest a block under its previous sibling ("in") or lift it out to its
 * parent's level ("out"). Returns the page's blocks.
 *
 * A page's blocks are a flat list in depth-first order; `parent_id` says who
 * owns whom. Both moves keep that order valid, so no `index` is touched:
 * - in: the block already follows its previous sibling's subtree.
 * - out: the block's later siblings become its children (they follow it), as
 *   in Notion — otherwise they would jump above it.
 * A block with nothing to nest under, or already at the top, is left alone.
 */
export const reparentBlock = (id: string, direction: "in" | "out") =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		return yield* sql.withTransaction(
			Effect.gen(function* () {
				const found = yield* sql<{
					page_id: string;
					parent_id: string | null;
					index: number;
				}>`SELECT page_id, parent_id, "index" FROM blocks WHERE id = ${id}`;
				const block = found[0];
				if (!block) return yield* new NotFoundError({ resource: "block", id });
				if (direction === "in") {
					const prev = yield* sql<{ id: string }>`
            SELECT id FROM blocks
            WHERE page_id = ${block.page_id} AND parent_id IS ${block.parent_id}
              AND "index" < ${block.index}
            ORDER BY "index" DESC LIMIT 1
          `;
					if (prev[0])
						yield* sql`UPDATE blocks SET parent_id = ${prev[0].id} WHERE id = ${id}`;
				} else if (block.parent_id) {
					const parent = yield* sql<{ parent_id: string | null }>`
            SELECT parent_id FROM blocks WHERE id = ${block.parent_id}
          `;
					yield* sql`
            UPDATE blocks SET parent_id = ${id}
            WHERE page_id = ${block.page_id} AND parent_id = ${block.parent_id}
              AND "index" > ${block.index}
          `;
					yield* sql`UPDATE blocks SET parent_id = ${parent[0]?.parent_id ?? null} WHERE id = ${id}`;
				}
				const rows = yield* sql.unsafe(
					`SELECT ${BLOCK_COLS} FROM blocks WHERE page_id = ? ORDER BY "index" ASC`,
					[block.page_id],
				);
				return rows.map(blockFromRow);
			}),
		);
	});

/**
 * Move a block, with its whole subtree, right before `targetId` or right after
 * `targetId`'s subtree, and make it a child of the target's parent (so a drop
 * at another indentation changes the parent). Returns the page's blocks.
 *
 * Keeps the page's list depth-first and rewrites `index` for it. A target
 * inside the moved subtree (or the block itself) would make the block its own
 * descendant: refused.
 */
export const moveBlock = (
	id: string,
	targetId: string,
	position: "before" | "after",
) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		return yield* sql.withTransaction(
			Effect.gen(function* () {
				const found = yield* sql<{ page_id: string }>`
          SELECT page_id FROM blocks WHERE id = ${id}`;
				if (!found[0])
					return yield* new NotFoundError({ resource: "block", id });
				const pageId = found[0].page_id;
				const all = yield* sql<{ id: string; parent_id: string | null }>`
          SELECT id, parent_id FROM blocks WHERE page_id = ${pageId} ORDER BY "index" ASC`;
				const target = all.find((b) => b.id === targetId);
				if (!target)
					return yield* new NotFoundError({ resource: "block", id: targetId });
				// Depth-first list: parents precede children, so one pass finds the subtree.
				const subtree = new Set([id]);
				for (const b of all)
					if (b.parent_id && subtree.has(b.parent_id)) subtree.add(b.id);
				if (subtree.has(targetId))
					return yield* new ValidationError({
						message: "A block cannot be moved into itself or its own children",
					});
				const moved = all.filter((b) => subtree.has(b.id));
				const rest = all.filter((b) => !subtree.has(b.id));
				let at = rest.findIndex((b) => b.id === targetId);
				if (position === "after") {
					// skip the target's own subtree
					const targetTree = new Set([targetId]);
					at++;
					while (at < rest.length && targetTree.has(rest[at].parent_id ?? "")) {
						targetTree.add(rest[at].id);
						at++;
					}
				}
				const order = [...rest.slice(0, at), ...moved, ...rest.slice(at)];
				for (let i = 0; i < order.length; i++)
					yield* sql`UPDATE blocks SET "index" = ${i} WHERE id = ${order[i].id}`;
				yield* sql`UPDATE blocks SET parent_id = ${target.parent_id} WHERE id = ${id}`;
				const rows = yield* sql.unsafe(
					`SELECT ${BLOCK_COLS} FROM blocks WHERE page_id = ? ORDER BY "index" ASC`,
					[pageId],
				);
				return rows.map(blockFromRow);
			}),
		);
	});

/**
 * Get all blocks that reference a specific page (backlinks).
 */
export const getBacklinks = (pageId: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const rows = yield* sql<{
			blockId: string;
			pageId: string;
			pageTitle: string;
			blockType: string;
			content: string;
		}>`
      SELECT b.id as "blockId", b.page_id as "pageId", p.title as "pageTitle", b.type as "blockType", b.content
      FROM blocks b
      JOIN pages p ON b.page_id = p.id
      WHERE (b.content LIKE ${`%data-page-ref="${pageId}"%`}
         OR (b.type = 'pageLink' AND b.content = ${pageId}))
        AND p.is_deleted = 0
    `;
		return rows.map(
			(r) =>
				new Backlink({
					blockId: r.blockId,
					pageId: r.pageId,
					pageTitle: r.pageTitle,
					blockType: r.blockType,
					content: r.content,
				}),
		);
	});
