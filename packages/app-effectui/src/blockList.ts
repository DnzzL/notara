import type { BlockSummary } from "./domain.ts";

export type Block = BlockSummary;

/** Block types drawn by their own renderer; every other type is a TipTap editor. */
export const RENDERED = new Set([
	"divider",
	"database",
	"pageLink",
	"people",
	"image",
	"pdf",
	"file",
	"viewReference",
]);

export const byIndex = (blocks: ReadonlyArray<Block>) =>
	blocks.toSorted((a, b) => a.index - b.index);

/** The block list with `created` at its index, the later ones shifted: the server's insert. */
export const insertAt = (blocks: ReadonlyArray<Block>, created: Block) =>
	byIndex([
		...blocks.map((b) =>
			b.index >= created.index ? { ...b, index: b.index + 1 } : b,
		),
		created,
	]);

/**
 * Whom a block inserted right after `id` belongs to: its first child slot
 * when it has children (so they stay under it), else its sibling slot.
 * the old front's parentForInsertAfter.
 */
export const parentForInsertAfter = (
	blocks: ReadonlyArray<Block>,
	id: string,
): string | null => {
	const list = byIndex(blocks);
	const i = list.findIndex((b) => b.id === id);
	const current = list[i];
	if (current === undefined) return null;
	return list[i + 1]?.parentId === id ? id : current.parentId;
};

/** A block and everything nested under it (the list is depth-first). */
export const subtreeOf = (blocks: ReadonlyArray<Block>, id: string) => {
	const tree = new Set([id]);
	for (const b of byIndex(blocks))
		if (b.parentId !== null && tree.has(b.parentId)) tree.add(b.id);
	return tree;
};

/**
 * The server's order and nesting, with the content the Model already holds:
 * a move answers with what the server had saved, which can trail the editor.
 * A block the server doesn't list yet (its create was issued after the move)
 * stays; one only the server lists (deleted here meanwhile) is dropped,
 * unless `addNew` (an upload, whose blocks the server made).
 */
export const adoptOrder = (
	local: ReadonlyArray<Block>,
	server: ReadonlyArray<Block>,
	addNew = false,
) => {
	const mine = new Map(local.map((b) => [b.id, b]));
	const listed = new Set(server.map((b) => b.id));
	return byIndex([
		...server.flatMap((b) => {
			const kept = mine.get(b.id);
			if (kept !== undefined) return [{ ...b, content: kept.content }];
			return addNew ? [b] : [];
		}),
		...local.filter((b) => !listed.has(b.id)),
	]);
};

/** Where a dragged block lands on `targetId`: after it moving down, before it moving up. */
export const dropPosition = (
	blocks: ReadonlyArray<Block>,
	id: string,
	targetId: string,
): "before" | "after" | null => {
	const list = byIndex(blocks);
	const from = list.findIndex((b) => b.id === id);
	const to = list.findIndex((b) => b.id === targetId);
	if (from === -1 || to === -1 || from === to) return null;
	return from < to ? "after" : "before";
};

/** The id a page's loose database (no block points at it) gets as a row. */
export const orphanRowId = (databaseId: string) => `db-${databaseId}`;
