import { Command, Component, Mount, Router, type View } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { ulid } from "ulidx";
import {
	addBlockControls,
	BLOCK_DRAG,
	ContextMenu,
	Gutter,
	menuItemsFor,
	onDatabaseName,
	SlashMenu,
	slashMatches,
} from "./BlockChrome.ts";
import {
	BlockEditorMessage,
	CreateBlock,
	CreateDatabase,
	DeleteBlock,
	DeleteDatabase,
	MoveBlock,
	ReparentBlock,
	SaveBlock,
	UploadFiles,
} from "./BlockEditorCommands.ts";
import {
	BlockEditorModel,
	BlockEditorProps,
	focusOn,
	type Message,
} from "./BlockEditorModel.ts";
import {
	duplicate,
	fromHost,
	insertBelow,
	mergeInto,
	runMenu,
	runSlash,
	step,
} from "./BlockEditorOps.ts";
import { AttachBlockEditor } from "./BlockHost.ts";
import {
	FileBlock,
	ImageBlock,
	PageLinkBlock,
	PdfBlock,
	PeopleBlock,
} from "./BlockRenderers.ts";
import {
	adoptOrder,
	type Block,
	byIndex,
	dropPosition,
	insertAt,
	orphanRowId,
	parentForInsertAfter,
	RENDERED,
} from "./blockList.ts";
import { defaultContentForType } from "./components/editorSchema.ts";
import { DatabaseView } from "./DatabaseView.ts";
import {
	blockDepths,
	computeNumberedRunIndices,
	reparentChanges,
	splitBlock,
} from "./lib/blockDocument.ts";
import { AppRoute } from "./routes.ts";
import * as kit from "./ui/index.ts";
import { ViewReferenceBlock } from "./ViewReferenceBlock.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

export { slashMatches } from "./BlockChrome.ts";
export {
	BlockEditorMessage,
	CreateBlock,
	CreateDatabase,
	DeleteBlock,
	DeleteDatabase,
	MoveBlock,
	ReparentBlock,
	SaveBlock,
	UploadFiles,
} from "./BlockEditorCommands.ts";
export { AttachBlockEditor } from "./BlockHost.ts";
export { adoptOrder, dropPosition, parentForInsertAfter } from "./blockList.ts";

/** A fresh ULID per click: the server only honours ULID block ids. */
const newBlock = () => BlockEditorMessage.ClickedNewBlock({ newId: ulid() });

export const BlockEditorNoDeps = Html.component({
	name: "BlockEditor",
	props: BlockEditorProps,
	model: BlockEditorModel,
	message: BlockEditorMessage,
	reads: { ws: WorkspaceContext },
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
					active: kit.stepMenu(key, slash.active, matches.length),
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
							workspaceId: $.reads.ws.workspace.id,
							pageId: $.props.pageId,
							files,
						}),
					),

		ClickedPageRef: ($, { pageId }) =>
			$.run(
				Router.push(
					AppRoute,
					AppRoute.Page({ params: { slug: $.reads.ws.slug, pageId } }),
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
					active: kit.stepMenu(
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
					kit.MENU_KEYS.has(key)
						? BlockEditorMessage.PressedMenuKey({ key, newId: ulid() })
						: undefined,
				{ preventDefault: true, capture: true },
			),
	],
	view: (h, model) => {
		// the old front's list counter: each numbered item shows its run index.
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
			// the old front's SortableBlock: hover gutter (+ and handle), then the block.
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
								workspaceId: h.reads.ws.workspace.id,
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
								workspaceId: h.reads.ws.workspace.id,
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
								workspaceId: h.reads.ws.workspace.id,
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
								workspaceId: h.reads.ws.workspace.id,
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
			...addBlockControls(
				h,
				{ blocks: model.blocks.length, loose: loose.length },
				newBlock,
			),
			// Databases no block points at follow the add-block bar, as in the old front.
			loose.map(rowFor),
			model.slash !== null &&
				matches.length > 0 &&
				SlashMenu(h, model.slash, matches),
		);
	},
});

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
