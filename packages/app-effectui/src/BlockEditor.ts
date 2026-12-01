import {
	Command,
	Component,
	Mount,
	Router,
	UiSchema,
	type View,
} from "@effect/ui";
import { Html, HtmlFiles, HtmlSubscription } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { ulid } from "ulidx";
import {
	blockDepths,
	computeNumberedRunIndices,
	reparentChanges,
	splitBlock,
	stepTarget,
} from "#block-document";
import { SLASH_COMMANDS } from "#block-types";
import { buttonClass } from "#button-styles";
import { defaultContentForType } from "#editor-schema";
import { MENU_KEYS, stepMenu } from "./appUi.ts";
import {
	AttachBlockEditor,
	FocusRequest,
	type HostEvent,
} from "./BlockHost.ts";
import {
	FileBlock,
	ImageBlock,
	PageLinkBlock,
	PdfBlock,
	PeopleBlock,
} from "./BlockRenderers.ts";
import { DatabaseView } from "./DatabaseView.ts";
import { DbApi } from "./DbApi.ts";
import { DatabasesTag } from "./dbDomain.ts";
import { BlockSummary } from "./domain.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { AppRoute } from "./routes.ts";
import { ViewReferenceBlock } from "./ViewReferenceBlock.ts";

export { AttachBlockEditor } from "./BlockHost.ts";

// ── Pure block-list helpers ──────────────────────────────────────────────────

type Block = BlockSummary;

/** Block types drawn by their own renderer; every other type is a TipTap editor. */
const RENDERED = new Set([
	"divider",
	"database",
	"pageLink",
	"people",
	"image",
	"pdf",
	"file",
	"viewReference",
]);

const byIndex = (blocks: ReadonlyArray<Block>) =>
	blocks.toSorted((a, b) => a.index - b.index);

/** The block list with `created` at its index, the later ones shifted: the server's insert. */
const insertAt = (blocks: ReadonlyArray<Block>, created: Block) =>
	byIndex([
		...blocks.map((b) =>
			b.index >= created.index ? { ...b, index: b.index + 1 } : b,
		),
		created,
	]);

/**
 * Whom a block inserted right after `id` belongs to: its first child slot
 * when it has children (so they stay under it), else its sibling slot.
 * packages/app's parentForInsertAfter.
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
const subtreeOf = (blocks: ReadonlyArray<Block>, id: string) => {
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

/** The slash commands matching `query`, by name or id (packages/app's SlashMenu filter). */
export const slashMatches = (query: string) => {
	const q = query.toLowerCase();
	return SLASH_COMMANDS.filter(
		(c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q),
	);
};

const BLOCK_DRAG = "application/x-notara-block";

const MENU_ITEMS = [
	{ id: "duplicate", label: "Duplicate", icon: "⎘" },
	{ id: "move-up", label: "Move up", icon: "↑" },
	{ id: "move-down", label: "Move down", icon: "↓" },
	{ id: "delete", label: "Delete", icon: "🗑" },
] as const;

/** A database's menu has one entry (packages/app's buildDatabaseMenuItems). */
const DATABASE_MENU_ITEMS = [
	{ id: "delete-database", label: "Delete database", icon: "🗑" },
] as const;

/** The id a page's loose database (no block points at it) gets as a row. */
const orphanRowId = (databaseId: string) => `db-${databaseId}`;

type MenuItem = { id: string; label: string; icon: string };

/** The entries for `blockId`'s menu: a database row (inline or loose) gets the database's. */
const menuItemsFor = (
	blocks: ReadonlyArray<Block>,
	blockId: string,
): ReadonlyArray<MenuItem> =>
	blockId.startsWith("db-") ||
	blocks.find((b) => b.id === blockId)?.type === "database"
		? DATABASE_MENU_ITEMS
		: MENU_ITEMS;

/**
 * packages/app's shouldOpenBlockMenu: a database's wrapper spans its whole table, so
 * only a right-click on its name opens the menu. The event payload has no target,
 * hence the hit test.
 */
const onDatabaseName = (x: number, y: number) =>
	globalThis.document?.elementFromPoint(x, y)?.closest(".db-toolbar-name") !=
	null;

// ── Messages and Commands ────────────────────────────────────────────────────

export const BlockEditorMessage = UiSchema.TaggedEnum({
	EditedBlock: {
		id: Schema.String,
		content: Schema.String,
		type: Schema.String,
	},
	/** Enter (or Mod-Enter mid-block): `before` stays, `after` is a new block. Whole HTML. */
	PressedEnter: {
		id: Schema.String,
		before: Schema.String,
		after: Schema.String,
		newType: Schema.NullOr(Schema.String),
		currentType: Schema.NullOr(Schema.String),
		newId: Schema.String,
	},
	/** Mod-Enter at the end, or the gutter's +. */
	RequestedBlockBelow: { id: Schema.String, newId: Schema.String },
	PressedBackspaceAtStart: { id: Schema.String, html: Schema.String },
	PressedDeleteAtEnd: { id: Schema.String },
	LeftBlockEdge: {
		id: Schema.String,
		dir: Schema.Literals(["prev", "next"]),
		x: Schema.NullOr(Schema.Number),
	},
	PressedTab: { id: Schema.String, direction: Schema.Literals(["in", "out"]) },
	PressedDuplicate: {
		id: Schema.String,
		html: Schema.String,
		newId: Schema.String,
	},
	PressedMoveKey: { id: Schema.String, dir: Schema.Literals(["up", "down"]) },
	TypedSlash: {
		id: Schema.String,
		query: Schema.String,
		top: Schema.Number,
		left: Schema.Number,
		stripped: Schema.String,
	},
	ClosedSlash: {},
	PressedSlashKey: { key: Schema.String, newId: Schema.String },
	HoveredSlashCommand: { index: Schema.Number },
	ClickedSlashCommand: { command: Schema.String, newId: Schema.String },
	PickedFiles: { files: Schema.Array(Schema.instanceOf(File)) },
	ClickedPageRef: { pageId: Schema.String },
	StartedBlockDrag: { id: Schema.String },
	DraggedOverBlock: { id: Schema.String },
	DroppedBlock: { id: Schema.String, targetId: Schema.String },
	EndedBlockDrag: {},
	ClickedBlockHandle: { id: Schema.String },
	/** Right-click: the menu opens at the pointer. */
	OpenedBlockMenu: { id: Schema.String, x: Schema.Number, y: Schema.Number },
	/** A database and its block (if any) are gone. */
	DeletedDatabase: { blockId: Schema.NullOr(Schema.String) },
	PressedMenuKey: { key: Schema.String, newId: Schema.String },
	HoveredMenuItem: { index: Schema.Number },
	ClickedMenuItem: { item: Schema.String, newId: Schema.String },
	ClickedOutsideMenu: {},
	ChangedBlock: { id: Schema.String, content: Schema.String },
	ToggledPdfPreview: { id: Schema.String },
	/** The "+ New block" row or the mobile button; the view mints the id. */
	ClickedNewBlock: { newId: Schema.String },
	/** The page's blocks as the server ordered them after a move. */
	MovedBlocks: { blocks: Schema.Array(BlockSummary) },
	/** The page's blocks after an upload added some. */
	UploadedFiles: { blocks: Schema.Array(BlockSummary) },
	SavedBlock: {},
	FailedSave: { error: Schema.String },
});

const failed = (e: { message: string }) =>
	BlockEditorMessage.FailedSave({ error: e.message });

export class SaveBlock extends Command.Service<SaveBlock>()(
	"notara/SaveBlock",
	{
		args: {
			id: Schema.String,
			content: Schema.String,
			/** Only when it changed (a markdown shortcut turned it into a list). */
			type: Schema.optional(Schema.String),
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id, content, type }) =>
				api.updateBlock(id, content, type).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

export class CreateBlock extends Command.Service<CreateBlock>()(
	"notara/CreateBlock",
	{
		args: {
			pageId: Schema.String,
			block: BlockSummary,
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ pageId, block }) =>
				api.createBlock({ ...block, pageId }).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** Deletes a block; the server drops its children with it. */
export class DeleteBlock extends Command.Service<DeleteBlock>()(
	"notara/DeleteBlock",
	{ args: { id: Schema.String }, success: BlockEditorMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id }) =>
				api.deleteBlock(id).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** Asks first (packages/app's window.confirm), then drops the database and its block. */
export class DeleteDatabase extends Command.Service<DeleteDatabase>()(
	"notara/DeleteDatabase",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			name: Schema.String,
			blockId: Schema.NullOr(Schema.String),
		},
		success: BlockEditorMessage,
		invalidates: () => [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			const db = yield* DbApi;
			return ({ workspaceId, databaseId, name, blockId }) =>
				Effect.gen(function* () {
					const sure = globalThis.confirm?.(
						`Delete database "${name}"? It can be restored from Trash.`,
					);
					if (sure !== true) return BlockEditorMessage.SavedBlock();
					yield* db.deleteDatabase(workspaceId, databaseId);
					if (blockId !== null) yield* api.deleteBlock(blockId);
					return BlockEditorMessage.DeletedDatabase({ blockId });
				}).pipe(
					Effect.match({ onSuccess: (message) => message, onFailure: failed }),
				);
		}),
	);
}

export class ReparentBlock extends Command.Service<ReparentBlock>()(
	"notara/ReparentBlock",
	{
		args: { id: Schema.String, direction: Schema.Literals(["in", "out"]) },
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id, direction }) =>
				api.reparentBlock(id, direction).pipe(
					Effect.match({
						onSuccess: (blocks) => BlockEditorMessage.MovedBlocks({ blocks }),
						onFailure: failed,
					}),
				);
		}),
	);
}

export class MoveBlock extends Command.Service<MoveBlock>()(
	"notara/MoveBlock",
	{
		args: {
			id: Schema.String,
			targetId: Schema.String,
			position: Schema.Literals(["before", "after"]),
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id, targetId, position }) =>
				api.moveBlock(id, targetId, position).pipe(
					Effect.match({
						onSuccess: (blocks) => BlockEditorMessage.MovedBlocks({ blocks }),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** Uploads files (the server adds a block each), then reads the page's blocks. */
export class UploadFiles extends Command.Service<UploadFiles>()(
	"notara/UploadFiles",
	{
		args: {
			workspaceId: Schema.String,
			pageId: Schema.String,
			files: Schema.Array(Schema.instanceOf(File)),
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ workspaceId, pageId, files }) =>
				Effect.forEach(files, (file) => api.uploadFile(pageId, file)).pipe(
					Effect.andThen(api.blocks(workspaceId, pageId)),
					Effect.match({
						onSuccess: (blocks) => BlockEditorMessage.UploadedFiles({ blocks }),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** /database: an Untitled database, shown after the page's blocks as in the app. */
export class CreateDatabase extends Command.Service<CreateDatabase>()(
	"notara/CreateDatabase",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: BlockEditorMessage,
		invalidates: () => [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const db = yield* DbApi;
			return ({ workspaceId, pageId }) =>
				db.createDatabase(workspaceId, pageId).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

// ── Component ────────────────────────────────────────────────────────────────

const Slash = Schema.Struct({
	blockId: Schema.String,
	query: Schema.String,
	top: Schema.Number,
	left: Schema.Number,
	/** The block without its `/query`. */
	stripped: Schema.String,
	active: Schema.Number,
});

const BlockMenu = Schema.Struct({
	blockId: Schema.String,
	active: Schema.Number,
	/** Where a right-click opened it; null for the handle's, which sits beside the row. */
	at: Schema.NullOr(Schema.Struct({ x: Schema.Number, y: Schema.Number })),
});

const Focus = Schema.Struct({ blockId: Schema.String, request: FocusRequest });

const BlockEditorProps = Schema.Struct({
	workspaceId: Schema.String,
	slug: Schema.String,
	pageId: Schema.String,
	blocks: Schema.Array(BlockSummary),
	/** The page's databases: those no block points at follow the blocks, as in packages/app. */
	databases: Schema.optional(
		Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String })),
	),
});

const BlockEditorModel = Schema.Struct({
	blocks: Schema.Array(BlockSummary),
	/** The last caret request, and the block it is for. */
	focus: Schema.NullOr(Focus),
	slash: Schema.NullOr(Slash),
	menu: Schema.NullOr(BlockMenu),
	dragging: Schema.NullOr(Schema.String),
	dropOver: Schema.NullOr(Schema.String),
	pdfPreviews: Schema.Array(Schema.String),
	error: Schema.NullOr(Schema.String),
});
type Model = typeof BlockEditorModel.Type;
type Message = typeof BlockEditorMessage.Type;
/** The `$` the update helpers below take. */
type Step = Component.Update<
	Model,
	Message,
	never,
	typeof BlockEditorProps.Type
>;

export const BlockEditorNoDeps = Html.component({
	name: "BlockEditor",
	props: BlockEditorProps,
	model: BlockEditorModel,
	message: BlockEditorMessage,
	restore: false,
}).make({
	init: ($) =>
		$.set({
			blocks: byIndex($.props.blocks),
			focus: null,
			slash: null,
			menu: null,
			dragging: null,
			dropOver: null,
			pdfPreviews: [],
			error: null,
		}),
	update: {
		EditedBlock: ($, { id, content, type }) => {
			const current = $.model.blocks.find((b) => b.id === id);
			if (current === undefined) return $.model;
			const typeChanged = type !== current.type;
			return $.evolve({
				blocks: $.model.blocks.map((b) =>
					b.id === id ? { ...b, content, type } : b,
				),
				error: null,
			}).run(
				SaveBlock.make(typeChanged ? { id, content, type } : { id, content }),
			);
		},

		PressedEnter: ($, { id, before, after, newType, currentType, newId }) => {
			const current = $.model.blocks.find((b) => b.id === id);
			if (current === undefined) return $.model;
			// Splitting is the existing pure module's job; this only applies it.
			const op = splitBlock(
				current,
				before,
				after,
				newId,
				newType ?? undefined,
				currentType ?? undefined,
				parentForInsertAfter($.model.blocks, id),
			);
			const type = op.updateBlock.type ?? current.type;
			const created = { ...op.insertBlock };
			return $.evolve({
				blocks: insertAt(
					$.model.blocks.map((b) =>
						b.id === id ? { ...b, content: op.updateBlock.content, type } : b,
					),
					created,
				),
				focus: focusOn($.model, created.id, { kind: "start" }),
				slash: null,
			}).run(
				SaveBlock.make(
					type === current.type
						? { id, content: op.updateBlock.content }
						: { id, content: op.updateBlock.content, type },
				),
				CreateBlock.make({ pageId: $.props.pageId, block: created }),
			);
		},

		RequestedBlockBelow: ($, { id, newId }) => {
			const current = $.model.blocks.find((b) => b.id === id);
			if (current === undefined) return $.model;
			return insertBelow($, current, {
				id: newId,
				type: "paragraph",
				content: defaultContentForType("paragraph"),
				focus: true,
			});
		},

		PressedBackspaceAtStart: ($, { id, html }) => {
			const list = $.model.blocks;
			const i = list.findIndex((b) => b.id === id);
			const prev = list[i - 1];
			// Deleting the merged-away block would take its children with it.
			if (prev === undefined || RENDERED.has(prev.type)) return $.model;
			if (list[i + 1]?.parentId === id) return $.model;
			return mergeInto($, prev.id, id, html);
		},

		PressedDeleteAtEnd: ($, { id }) => {
			const list = $.model.blocks;
			const i = list.findIndex((b) => b.id === id);
			const next = list[i + 1];
			if (next === undefined || RENDERED.has(next.type)) return $.model;
			if (list[i + 2]?.parentId === next.id) return $.model;
			return mergeInto($, id, next.id, next.content);
		},

		LeftBlockEdge: ($, { id, dir, x }) => {
			const list = $.model.blocks;
			const i = list.findIndex((b) => b.id === id);
			const target = list[dir === "prev" ? i - 1 : i + 1];
			if (target === undefined) return $.model;
			const edge = dir === "prev" ? "bottom" : "top";
			return $.evolve({
				focus: focusOn(
					$.model,
					target.id,
					x === null
						? { kind: edge === "top" ? "start" : "end" }
						: { kind: "column", x, edge },
				),
			});
		},

		PressedTab: ($, { id, direction }) => {
			const changes = reparentChanges($.model.blocks, id, direction);
			if (changes.size === 0) return $.model;
			// Shown at once; the server's answer (MovedBlocks) has the last word.
			return $.evolve({
				blocks: $.model.blocks.map((b) =>
					changes.has(b.id) ? { ...b, parentId: changes.get(b.id) ?? null } : b,
				),
			}).run(ReparentBlock.make({ id, direction }));
		},

		PressedDuplicate: ($, { id, html, newId }) => duplicate($, id, html, newId),

		PressedMoveKey: ($, { id, dir }) => step($, id, dir),

		TypedSlash: ($, { id, query, top, left, stripped }) =>
			$.evolve({
				slash: {
					blockId: id,
					query,
					top,
					left,
					stripped,
					active:
						$.model.slash?.blockId === id && $.model.slash.query === query
							? $.model.slash.active
							: 0,
				},
			}),

		ClosedSlash: ($) => $.evolve({ slash: null }),

		PressedSlashKey: ($, { key, newId }) => {
			const slash = $.model.slash;
			if (slash === null) return $.model;
			const matches = slashMatches(slash.query);
			if (key === "Escape") return $.evolve({ slash: null });
			if (key === "Enter" || key === "Tab") {
				const command = matches[slash.active];
				return command === undefined
					? $.evolve({ slash: null })
					: runSlash($, command.id, newId);
			}
			return $.evolve({
				slash: {
					...slash,
					active: stepMenu(key, slash.active, matches.length),
				},
			});
		},

		HoveredSlashCommand: ($, { index }) =>
			$.model.slash === null
				? $.model
				: $.evolve({ slash: { ...$.model.slash, active: index } }),

		ClickedSlashCommand: ($, { command, newId }) => runSlash($, command, newId),

		PickedFiles: ($, { files }) =>
			files.length === 0
				? $.model
				: $.evolve({ error: null }).run(
						UploadFiles.make({
							workspaceId: $.props.workspaceId,
							pageId: $.props.pageId,
							files,
						}),
					),

		ClickedPageRef: ($, { pageId }) =>
			$.run(
				Router.push(
					AppRoute,
					AppRoute.Page({ params: { slug: $.props.slug, pageId } }),
				).pipe(Command.asNoop),
			),

		StartedBlockDrag: ($, { id }) => $.evolve({ dragging: id, menu: null }),

		DraggedOverBlock: ($, { id }) =>
			$.model.dropOver === id ? $.model : $.evolve({ dropOver: id }),

		DroppedBlock: ($, { id, targetId }) => {
			const position = dropPosition($.model.blocks, id, targetId);
			const done = $.evolve({ dragging: null, dropOver: null });
			return position === null
				? done
				: done.run(MoveBlock.make({ id, targetId, position }));
		},

		EndedBlockDrag: ($) => $.evolve({ dragging: null, dropOver: null }),

		ClickedBlockHandle: ($, { id }) =>
			$.evolve({ menu: { blockId: id, active: 0, at: null } }),

		OpenedBlockMenu: ($, { id, x, y }) =>
			$.evolve({ menu: { blockId: id, active: 0, at: { x, y } } }),

		DeletedDatabase: ($, { blockId }) =>
			blockId === null
				? $.model
				: $.evolve({ blocks: $.model.blocks.filter((b) => b.id !== blockId) }),

		PressedMenuKey: ($, { key, newId }) => {
			const menu = $.model.menu;
			if (menu === null) return $.model;
			if (key === "Escape") return $.evolve({ menu: null });
			if (key === "Enter") {
				const item = menuItemsFor($.model.blocks, menu.blockId)[menu.active];
				return item === undefined
					? $.model
					: runMenu($, menu.blockId, item.id, newId);
			}
			return $.evolve({
				menu: {
					...menu,
					active: stepMenu(
						key,
						menu.active,
						menuItemsFor($.model.blocks, menu.blockId).length,
					),
				},
			});
		},

		HoveredMenuItem: ($, { index }) =>
			$.model.menu === null
				? $.model
				: $.evolve({ menu: { ...$.model.menu, active: index } }),

		ClickedMenuItem: ($, { item, newId }) =>
			$.model.menu === null
				? $.model
				: runMenu($, $.model.menu.blockId, item, newId),

		ClickedOutsideMenu: ($) => $.evolve({ menu: null }),

		ChangedBlock: ($, { id, content }) =>
			$.evolve({
				blocks: $.model.blocks.map((b) =>
					b.id === id ? { ...b, content } : b,
				),
			}).run(SaveBlock.make({ id, content })),

		ToggledPdfPreview: ($, { id }) =>
			$.evolve({
				pdfPreviews: $.model.pdfPreviews.includes(id)
					? $.model.pdfPreviews.filter((x) => x !== id)
					: [...$.model.pdfPreviews, id],
			}),

		ClickedNewBlock: ($, { newId }) => {
			const last = $.model.blocks.at(-1);
			const created = {
				id: newId,
				type: "paragraph",
				content: defaultContentForType("paragraph"),
				parentId: null,
				index: last === undefined ? 0 : last.index + 1,
			};
			return $.evolve({
				blocks: [...$.model.blocks, created],
				focus: focusOn($.model, newId, { kind: "start" }),
			}).run(CreateBlock.make({ pageId: $.props.pageId, block: created }));
		},

		MovedBlocks: ($, { blocks }) =>
			$.evolve({ blocks: adoptOrder($.model.blocks, blocks), error: null }),

		UploadedFiles: ($, { blocks }) =>
			$.evolve({
				blocks: adoptOrder($.model.blocks, blocks, true),
				error: null,
			}),

		SavedBlock: ($) => $.model,
		FailedSave: ($, { error }) => $.evolve({ error }),
	},
	subscriptions: ({ model }) => [
		model.menu !== null &&
			HtmlSubscription.onDocument(
				"keydown",
				({ key }) =>
					MENU_KEYS.has(key)
						? BlockEditorMessage.PressedMenuKey({ key, newId: ulid() })
						: undefined,
				{ preventDefault: true, capture: true },
			),
	],
	view: (h, model) => {
		// packages/app's list counter: each numbered item shows its run index.
		const runs = computeNumberedRunIndices(model.blocks);
		const depths = blockDepths(model.blocks);
		const matches = model.slash === null ? [] : slashMatches(model.slash.query);
		// Databases no block points at follow the blocks as rows of their own.
		const inline = new Set(
			model.blocks.filter((b) => b.type === "database").map((b) => b.content),
		);
		const loose: ReadonlyArray<Block> = (h.props.databases ?? [])
			.filter((d) => !inline.has(d.id))
			.map((d, n) => ({
				id: orphanRowId(d.id),
				type: "database",
				content: d.id,
				parentId: null,
				index: model.blocks.length + n,
			}));
		const rowFor = (block: Block, i: number) => {
			// packages/app's SortableBlock: hover gutter (+ and handle), then the block.
			const row = (content: View.Content<Message, any>, framed = true) =>
				h.div
					.key(block.id)
					.class("relative flex flex-col data-[block-type=database]:my-2")
					.attr("data-block-type", block.type)
					.attr("data-block-id", block.id)
					.style({
						...(runs.has(block.id)
							? { "--numbered-run": String(runs.get(block.id)) }
							: {}),
						...((depths.get(block.id) ?? 0) > 0
							? { marginLeft: `${(depths.get(block.id) ?? 0) * 24}px` }
							: {}),
						...(model.dragging === block.id ? { opacity: "0.3" } : {}),
					})
					.on(
						"contextmenu",
						({ x, y }) =>
							block.type === "database" && !onDatabaseName(x, y)
								? undefined
								: BlockEditorMessage.OpenedBlockMenu({ id: block.id, x, y }),
						{ preventDefault: true },
					)
					.dropTarget({ accepts: [BLOCK_DRAG], dropEffect: "move" })
					.on("dragover", () =>
						BlockEditorMessage.DraggedOverBlock({ id: block.id }),
					)
					.on("drop", ({ data }) => {
						const dragged = data[BLOCK_DRAG];
						return dragged === undefined
							? undefined
							: BlockEditorMessage.DroppedBlock({
									id: dragged,
									targetId: block.id,
								});
					})
					.children(
						model.dragging !== null &&
							model.dragging !== block.id &&
							model.dropOver === block.id &&
							h.div.class(
								"h-0.5 bg-accent rounded-sm my-0.5 shadow-[0_0_6px_var(--accent-glow)]",
							),
						h.div
							.class(
								"group relative flex items-start gap-1 py-px rounded transition-[background] duration-[var(--t)] ease-[var(--ease)]",
							)
							.children(
								Gutter(h, block),
								model.menu?.blockId === block.id && ContextMenu(h, model),
								h.div
									.class("flex-1 min-w-0")
									.children(
										framed
											? h.div
													.class("block-node")
													.attr("data-block-index", String(i))
													.attr("data-block-type", block.type)
													.children(content)
											: content,
									),
							),
					);
			switch (block.type) {
				case "divider":
					return row(h.hr.class("block-divider"), false);
				case "database":
					// The block's content is the id of the database shown there.
					return row(
						DatabaseView(h, {
							key: block.id,
							props: {
								workspaceId: h.props.workspaceId,
								pageId: h.props.pageId,
								databaseId: block.content,
							},
						}),
						false,
					);
				case "pageLink":
					return row(
						PageLinkBlock(h, {
							key: block.id,
							props: {
								workspaceId: h.props.workspaceId,
								slug: h.props.slug,
								content: block.content,
							},
							onEmit: {
								Changed: ({ content }) =>
									BlockEditorMessage.ChangedBlock({ id: block.id, content }),
							},
						}),
						false,
					);
				case "people":
					return row(
						PeopleBlock(h, {
							key: block.id,
							props: {
								workspaceId: h.props.workspaceId,
								content: block.content,
							},
							onEmit: {
								Changed: ({ content }) =>
									BlockEditorMessage.ChangedBlock({ id: block.id, content }),
							},
						}),
						false,
					);
				case "image":
					return row(ImageBlock(h, block.content), false);
				case "file":
					return row(FileBlock(h, block.content), false);
				case "pdf":
					return row(
						PdfBlock(
							h,
							block.content,
							model.pdfPreviews.includes(block.id),
							BlockEditorMessage.ToggledPdfPreview({ id: block.id }),
						),
						false,
					);
				case "viewReference":
					return row(
						ViewReferenceBlock(h, {
							key: block.id,
							props: {
								workspaceId: h.props.workspaceId,
								content: block.content,
							},
							onEmit: {
								Changed: ({ content }) =>
									BlockEditorMessage.ChangedBlock({ id: block.id, content }),
							},
						}),
						false,
					);
			}
			const focus =
				model.focus?.blockId === block.id ? model.focus.request : null;
			return row(
				h.div.onMount(
					AttachBlockEditor({
						id: block.id,
						type: block.type,
						content: block.content,
						focus,
						hasPrev: i > 0,
						hasNext: i < model.blocks.length - 1,
						slashOpen: model.slash?.blockId === block.id && matches.length > 0,
					}).pipe(Mount.map((event) => fromHost(block.id, event))),
				),
			);
		};
		return h.div.class("editor").children(
			model.error !== null &&
				h.p.class("auth-error").attr("role", "alert").children(model.error),
			model.blocks.map(rowFor),
			// packages/app's empty-page box: the only way into a blank page.
			model.blocks.length === 0 &&
				loose.length === 0 &&
				h.button
					.key("empty")
					.class(
						"flex flex-col items-center justify-center gap-2 w-full min-h-[100px] text-center rounded border-2 border-dashed border-border-mid bg-transparent cursor-pointer transition-[border-color,background] duration-[var(--t)] ease-[var(--ease)] hover:border-accent hover:bg-accent-dim max-[880px]:min-h-[80px]",
					)
					.attr("type", "button")
					.on("click", newBlock)
					.children(
						h.span
							.class("text-[14px] text-text-3")
							.children("This page is empty"),
						h.span
							.class(buttonClass({ variant: "secondary", size: "sm" }))
							.children("+ New block"),
					),
			// packages/app's add-block bar and mobile floating button: both append.
			model.blocks.length > 0 && [
				h.button
					.key("new-block")
					.class(
						"group flex items-center gap-2 py-1.5 pl-[52px] pr-0 mt-1 opacity-35 cursor-pointer transition-opacity duration-[var(--t)] ease-[var(--ease)] border-none bg-transparent w-full text-left text-[14px] text-text-3 hover:opacity-70 active:opacity-100 max-[880px]:pl-3 max-[880px]:opacity-60",
					)
					.attr("type", "button")
					.on("click", newBlock)
					.children(
						h.span
							.class(
								"inline-flex items-center justify-center w-6 h-6 rounded-full border-[1.5px] border-border-mid text-[16px] leading-none shrink-0 transition-[border-color] duration-[var(--t)] ease-[var(--ease)] group-hover:border-accent",
							)
							.attr("aria-hidden", "true")
							.children("+"),
						h.span.children("New block"),
					),
				h.button
					.key("fab")
					.class("fab-add-block")
					.attr("type", "button")
					.attr("aria-label", "Add block")
					.on("click", newBlock)
					.children(
						h.svg
							.attrs({
								width: "20",
								height: "20",
								viewBox: "0 0 20 20",
								fill: "none",
								"aria-hidden": "true",
							})
							.children(
								h.path.attrs({
									d: "M10 4v12M4 10h12",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
								}),
							),
					),
			],
			// Databases no block points at follow the add-block bar, as in packages/app.
			loose.map(rowFor),
			model.slash !== null &&
				matches.length > 0 &&
				SlashMenu(h, model.slash, matches),
		);
	},
});

/** A fresh ULID per click: the server only honours ULID block ids. */
const newBlock = () => BlockEditorMessage.ClickedNewBlock({ newId: ulid() });

const focusOn = (
	model: Model,
	blockId: string,
	target: FocusRequest["target"],
	content: string | null = null,
	merge: string | null = null,
) => ({
	blockId,
	request: {
		seq: (model.focus?.request.seq ?? 0) + 1,
		target,
		content,
		merge,
	},
});

/** `fromId` disappears into `intoId`; that block's editor joins them (see FocusRequest). */
const mergeInto = ($: Step, intoId: string, fromId: string, html: string) =>
	$.evolve({
		blocks: $.model.blocks.filter((b) => b.id !== fromId),
		focus: focusOn($.model, intoId, { kind: "end" }, null, html),
	}).run(DeleteBlock.make({ id: fromId }));

/** A new block right after `current`, inside it when it has children. */
const insertBelow = (
	$: Step,
	current: Block,
	block: { id: string; type: string; content: string; focus: boolean },
) => {
	const created = {
		id: block.id,
		type: block.type,
		content: block.content,
		index: current.index + 1,
		parentId: parentForInsertAfter($.model.blocks, current.id),
	};
	return $.evolve({
		blocks: insertAt($.model.blocks, created),
		focus: block.focus
			? focusOn($.model, created.id, { kind: "start" })
			: $.model.focus,
	}).run(CreateBlock.make({ pageId: $.props.pageId, block: created }));
};

/**
 * Cmd+D and the menu's Duplicate: a copy with the same type, content and
 * parent, after the block's subtree (packages/app's duplicateBlock): right
 * after the block, its children would be drawn under the copy.
 */
const duplicate = ($: Step, id: string, html: string | null, newId: string) => {
	const current = $.model.blocks.find((b) => b.id === id);
	if (current === undefined || current.type === "database") return $.model;
	const tree = subtreeOf($.model.blocks, id);
	const last = Math.max(
		...$.model.blocks.filter((b) => tree.has(b.id)).map((b) => b.index),
	);
	const created = {
		id: newId,
		type: current.type,
		content: html ?? current.content,
		index: last + 1,
		parentId: current.parentId,
	};
	return $.evolve({
		blocks: insertAt($.model.blocks, created),
		menu: null,
	}).run(CreateBlock.make({ pageId: $.props.pageId, block: created }));
};

/** Cmd+Shift+↑/↓: past the neighbouring sibling, subtree and all. */
const step = ($: Step, id: string, dir: "up" | "down") => {
	const target = stepTarget($.model.blocks, id, dir);
	const done = $.evolve({ menu: null });
	return target === null ? done : done.run(MoveBlock.make({ id, ...target }));
};

const runMenu = ($: Step, blockId: string, item: string, newId: string) => {
	switch (item) {
		case "duplicate":
			return duplicate($, blockId, null, newId);
		case "move-up":
			return step($, blockId, "up");
		case "move-down":
			return step($, blockId, "down");
		case "delete": {
			const gone = subtreeOf($.model.blocks, blockId);
			return $.evolve({
				blocks: $.model.blocks.filter((b) => !gone.has(b.id)),
				menu: null,
			}).run(DeleteBlock.make({ id: blockId }));
		}
		case "delete-database": {
			const inline = $.model.blocks.find((b) => b.id === blockId);
			const databaseId = inline?.content ?? blockId.slice("db-".length);
			return $.evolve({ menu: null }).run(
				DeleteDatabase.make({
					workspaceId: $.props.workspaceId,
					databaseId,
					name:
						($.props.databases ?? []).find((d) => d.id === databaseId)?.name ||
						"Untitled",
					blockId: inline?.id ?? null,
				}),
			);
		}
	}
	return $.evolve({ menu: null });
};

/**
 * A picked slash command. One that fills a block replaces this one in place
 * (packages/app replaces the whole block); the others take the `/query` out
 * and add their block, database or upload after it.
 */
const runSlash = ($: Step, command: string, newId: string) => {
	const slash = $.model.slash;
	const current = $.model.blocks.find((b) => b.id === slash?.blockId);
	const def = SLASH_COMMANDS.find((c) => c.id === command);
	if (slash === null || current === undefined || def === undefined)
		return $.evolve({ slash: null });
	const content = def.defaultContent ?? slash.stripped;
	const kept = $.evolve({
		slash: null,
		blocks: $.model.blocks.map((b) =>
			b.id === current.id ? { ...b, content } : b,
		),
		focus: focusOn($.model, current.id, { kind: "end" }, content),
	});
	const save = SaveBlock.make({ id: current.id, content });
	if (def.defaultContent !== null) return kept.run(save);
	switch (command) {
		case "database":
			return kept.run(
				save,
				CreateDatabase.make({
					workspaceId: $.props.workspaceId,
					pageId: $.props.pageId,
				}),
			);
		case "image":
		case "file":
			return kept.run(
				save,
				HtmlFiles.pick((picked) => BlockEditorMessage.PickedFiles(picked), {
					multiple: true,
				}),
			);
	}
	// divider, pageLink, people, viewReference: a block of that type below.
	const created = {
		id: newId,
		type: command,
		content: defaultContentForType(command),
		index: current.index + 1,
		parentId: parentForInsertAfter($.model.blocks, current.id),
	};
	return kept
		.evolve({ blocks: (blocks) => insertAt(blocks, created) })
		.run(save, CreateBlock.make({ pageId: $.props.pageId, block: created }));
};

/** The host's facts, as this component's messages. */
const fromHost = (id: string, event: HostEvent) => {
	switch (event._tag) {
		case "Edited":
			return BlockEditorMessage.EditedBlock({
				id,
				content: event.html,
				type: event.type,
			});
		case "Split":
			return BlockEditorMessage.PressedEnter({
				id,
				before: event.before,
				after: event.after,
				newType: event.newType,
				currentType: event.currentType,
				newId: event.newId,
			});
		case "InsertedAfter":
			return BlockEditorMessage.RequestedBlockBelow({ id, newId: event.newId });
		case "MergedBack":
			return BlockEditorMessage.PressedBackspaceAtStart({
				id,
				html: event.html,
			});
		case "MergedForward":
			return BlockEditorMessage.PressedDeleteAtEnd({ id });
		case "LeftEdge":
			return BlockEditorMessage.LeftBlockEdge({
				id,
				dir: event.dir,
				x: event.x,
			});
		case "Reparented":
			return BlockEditorMessage.PressedTab({ id, direction: event.direction });
		case "Duplicated":
			return BlockEditorMessage.PressedDuplicate({
				id,
				html: event.html,
				newId: event.newId,
			});
		case "Stepped":
			return BlockEditorMessage.PressedMoveKey({ id, dir: event.dir });
		case "SlashTyped":
			return BlockEditorMessage.TypedSlash({
				id,
				query: event.query,
				top: event.top,
				left: event.left,
				stripped: event.stripped,
			});
		case "SlashGone":
			return BlockEditorMessage.ClosedSlash();
		case "SlashKey":
			return BlockEditorMessage.PressedSlashKey({
				key: event.key,
				newId: event.newId,
			});
		case "ClickedPageRef":
			return BlockEditorMessage.ClickedPageRef({ pageId: event.pageId });
	}
};

// ── View pieces ──────────────────────────────────────────────────────────────

/** packages/app's hover gutter: "+" adds a block below, the handle drags or opens the menu. */
const Gutter = (h: Html.H<Message>, block: Block) =>
	h.div
		.class(
			"flex items-center gap-0 w-12 shrink-0 mt-0.5 opacity-0 transition-opacity duration-[var(--t)] ease-[var(--ease)] group-hover:opacity-100 focus-within:opacity-100 pointer-events-none group-hover:pointer-events-auto relative z-20 max-[880px]:hidden",
		)
		.children(
			h.button
				.class(
					`${buttonClass({ variant: "ghost", size: "sm", icon: true })} w-[22px] h-[22px] text-[18px]`,
				)
				.attr("type", "button")
				.attr("title", "Add block below")
				.attr("aria-label", "Add block below")
				.on("click", () =>
					BlockEditorMessage.RequestedBlockBelow({
						id: block.id,
						newId: ulid(),
					}),
				)
				.children("+"),
			h.button
				.class(
					"flex items-center justify-center w-6 h-6 cursor-grab shrink-0 mt-0.5 rounded border-none bg-transparent p-0 text-text-3 transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 active:cursor-grabbing",
				)
				.attr("type", "button")
				.attr("title", "Click for options, drag to reorder")
				.attr("aria-label", "Block options")
				.attr("aria-haspopup", "menu")
				.attr("data-drag-handle", "true")
				.draggable({ [BLOCK_DRAG]: block.id })
				.on("dragstart", BlockEditorMessage.StartedBlockDrag({ id: block.id }))
				.on("dragend", BlockEditorMessage.EndedBlockDrag())
				.on("click", BlockEditorMessage.ClickedBlockHandle({ id: block.id }))
				.children(
					// packages/app's DragHandle icon.
					h.svg
						.attrs({
							width: "16",
							height: "16",
							viewBox: "0 0 16 16",
							fill: "currentColor",
							"aria-hidden": "true",
						})
						.children(
							...[
								[5, 3],
								[11, 3],
								[5, 8],
								[11, 8],
								[5, 13],
								[11, 13],
							].map(([cx, cy]) =>
								h.circle.attrs({ cx: String(cx), cy: String(cy), r: "1.5" }),
							),
						),
				),
		);

/** packages/app's SlashMenu, at the caret. */
const SlashMenu = (
	h: Html.H<Message>,
	slash: typeof Slash.Type,
	matches: ReturnType<typeof slashMatches>,
) =>
	h.div
		.key("slash-menu")
		.class(
			"bg-surface border border-border-mid rounded shadow-[var(--shadow-xl)] p-1.5 min-w-[272px] max-h-[400px] overflow-y-auto [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm",
		)
		.attr("data-slash-menu", "")
		.attr("role", "listbox")
		.attr("aria-label", "Blocks")
		.style({
			position: "fixed",
			top: `${slash.top}px`,
			left: `${slash.left}px`,
			zIndex: "9999",
		})
		.children(
			h.div
				.class(
					"px-2.5 pt-2 pb-1 text-[10.5px] font-semibold text-text-3 uppercase tracking-[0.07em]",
				)
				.children("Blocks"),
			matches.map((cmd, index) =>
				h.button
					.key(cmd.id)
					.class(
						`flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13.5px] text-text-2 rounded font-[family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text ${index === slash.active ? "bg-accent-dim text-accent" : ""}`,
					)
					.attr("type", "button")
					.attr("role", "option")
					.attr("aria-selected", String(index === slash.active))
					.attr("tabindex", "-1")
					// Keeps the caret in the block: a click must not blur its editor.
					.on("mousedown", () => undefined, { preventDefault: true })
					.on("mouseenter", BlockEditorMessage.HoveredSlashCommand({ index }))
					.on(
						"click",
						BlockEditorMessage.ClickedSlashCommand({
							command: cmd.id,
							newId: ulid(),
						}),
					)
					.children(
						h.span
							.class(
								"flex items-center justify-center w-7 h-7 bg-surface-3 border border-border rounded-lg text-[13px] shrink-0",
							)
							.attr("aria-hidden", "true")
							.children(cmd.icon),
						h.div
							.class("flex items-center flex-1 justify-between gap-2")
							.children(
								h.span.class("font-medium").children(cmd.name),
								h.span
									.class(
										"text-[11px] text-text-3 [font-family:var(--font-mono)]",
									)
									.children(cmd.shortcut),
							),
					),
			),
		);

/** packages/app's BlockContextMenu, opened by the handle: 4px right of it, level with it. */
const ContextMenu = (h: Html.H<Message>, model: Model) => {
	const menu = model.menu;
	if (menu === null) return null;
	const items = menuItemsFor(model.blocks, menu.blockId);
	return [
		h.div
			.key("menu-scrim")
			.class("fixed inset-0 z-[999]")
			.on("mousedown", BlockEditorMessage.ClickedOutsideMenu()),
		h.div
			.key("block-menu")
			.class(
				"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] p-1.5 min-w-[210px] flex flex-col gap-0.5 [animation:modal-pop_0.12s_var(--ease-spring)]",
			)
			.attr("role", "menu")
			.style(
				menu.at === null
					? { position: "absolute", top: "5px", left: "50px", zIndex: "1000" }
					: {
							// A right-click's menu is clamped to the viewport, as in packages/app.
							position: "fixed",
							top: `min(${menu.at.y}px, calc(100vh - ${items.length * 32 + 20}px))`,
							left: `min(${menu.at.x}px, calc(100vw - 220px))`,
							zIndex: "1000",
						},
			)
			.children(
				items.flatMap((item, i) => {
					const disabled =
						(item.id === "move-up" &&
							stepTarget(model.blocks, menu.blockId, "up") === null) ||
						(item.id === "move-down" &&
							stepTarget(model.blocks, menu.blockId, "down") === null);
					const danger = item.id.startsWith("delete");
					return [
						danger &&
							i > 0 &&
							!items[i - 1]?.id.startsWith("delete") &&
							h.div
								.key("sep")
								.attr("role", "separator")
								.class("h-px bg-border my-1 -mx-1.5"),
						h.button
							.key(item.id)
							.class(danger ? MENU_ITEM_DANGER : MENU_ITEM_BASE)
							.attr("type", "button")
							.attr("role", "menuitem")
							.attr("disabled", disabled ? "" : undefined)
							.attr("data-active", i === menu.active ? "" : undefined)
							.on(
								"mouseenter",
								BlockEditorMessage.HoveredMenuItem({ index: i }),
							)
							.on(
								"click",
								BlockEditorMessage.ClickedMenuItem({
									item: item.id,
									newId: ulid(),
								}),
							)
							.children(
								h.span
									.class(
										"inline-flex items-center justify-center w-[18px] h-[18px] text-[13px] shrink-0",
									)
									.attr("aria-hidden", "true")
									.children(item.icon),
								h.span.class("flex-1").children(item.label),
							),
					];
				}),
			),
	];
};

const MENU_ITEM_BASE =
	"flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13px] text-text-2 rounded-md transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-40 disabled:cursor-default disabled:pointer-events-none hover:bg-surface-3 hover:text-text data-[active]:bg-surface-3 data-[active]:text-text";
// What packages/app's cn() (tailwind-merge) leaves of the base plus its danger classes:
// concatenated, both colours stay and the base one wins.
const MENU_ITEM_DANGER =
	"flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13px] rounded-md transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-40 disabled:cursor-default disabled:pointer-events-none text-danger hover:bg-danger-dim hover:text-danger data-[active]:text-text data-[active]:bg-danger-dim";

export const BlockEditor = BlockEditorNoDeps.pipe(
	Component.provide(SaveBlock.layer),
	Component.provide(CreateBlock.layer),
	Component.provide(DeleteBlock.layer),
	Component.provide(ReparentBlock.layer),
	Component.provide(MoveBlock.layer),
	Component.provide(UploadFiles.layer),
	Component.provide(CreateDatabase.layer),
	Component.provide(DeleteDatabase.layer),
);
