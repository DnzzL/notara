import type { Html } from "effect/ui/html";
import { ulid } from "ulidx";
import { BlockEditorMessage } from "./BlockEditorCommands.ts";
import type { Message, Model, Slash } from "./BlockEditorModel.ts";
import type { Block } from "./blockList.ts";
import { SLASH_COMMANDS } from "./components/blockTypes.ts";
import { stepTarget } from "./lib/blockDocument.ts";
import * as kit from "./ui/index.ts";

/** The slash commands matching `query`, by name or id (the old front's SlashMenu filter). */
export const slashMatches = (query: string) => {
	const q = query.toLowerCase();
	return SLASH_COMMANDS.filter(
		(c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q),
	);
};

export const BLOCK_DRAG = "application/x-notara-block";

export const MENU_ITEMS = [
	{ id: "duplicate", label: "Duplicate", icon: "⎘" },
	{ id: "move-up", label: "Move up", icon: "↑" },
	{ id: "move-down", label: "Move down", icon: "↓" },
	{ id: "delete", label: "Delete", icon: "🗑" },
] as const;

/** A database's menu has one entry (the old front's buildDatabaseMenuItems). */
const DATABASE_MENU_ITEMS = [
	{ id: "delete-database", label: "Delete database", icon: "🗑" },
] as const;

type MenuItem = { id: string; label: string; icon: string };

/** The entries for `blockId`'s menu: a database row (inline or loose) gets the database's. */
export const menuItemsFor = (
	blocks: ReadonlyArray<Block>,
	blockId: string,
): ReadonlyArray<MenuItem> =>
	blockId.startsWith("db-") ||
	blocks.find((b) => b.id === blockId)?.type === "database"
		? DATABASE_MENU_ITEMS
		: MENU_ITEMS;

/**
 * the old front's shouldOpenBlockMenu: a database's wrapper spans its whole table, so
 * only a right-click on its name opens the menu. The event payload has no target,
 * hence the hit test.
 */
export const onDatabaseName = (x: number, y: number) =>
	globalThis.document?.elementFromPoint(x, y)?.closest(".db-toolbar-name") !=
	null;

// ── View pieces ──────────────────────────────────────────────────────────────

/** the old front's hover gutter: "+" adds a block below, the handle drags or opens the menu. */
export const Gutter = (h: Html.H<Message>, block: Block) =>
	h.div
		.class(
			"flex items-center gap-0 w-12 shrink-0 mt-0.5 opacity-0 transition-opacity duration-[var(--t)] ease-[var(--ease)] group-hover:opacity-100 focus-within:opacity-100 pointer-events-none group-hover:pointer-events-auto relative z-20 max-[880px]:hidden",
		)
		.children(
			kit
				.button(h, { look: "blockAddBelow" })
				.attr("title", "Add block below")
				.attr("aria-label", "Add block below")
				.on("click", () =>
					BlockEditorMessage.RequestedBlockBelow({
						id: block.id,
						newId: ulid(),
					}),
				)
				.children("+"),
			kit
				.button(h, { look: "blockHandle" })
				.attr("title", "Click for options, drag to reorder")
				.attr("aria-label", "Block options")
				.attr("aria-haspopup", "menu")
				.attr("data-drag-handle", "true")
				.draggable({ [BLOCK_DRAG]: block.id })
				.on("dragstart", BlockEditorMessage.StartedBlockDrag({ id: block.id }))
				.on("dragend", BlockEditorMessage.EndedBlockDrag())
				.on("click", BlockEditorMessage.ClickedBlockHandle({ id: block.id }))
				.children(
					// the old front's DragHandle icon.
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

/** the old front's SlashMenu, at the caret. */
export const SlashMenu = (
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
		.attr("data-fit", "")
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
				kit
					.menuItem(h, { look: "slashCommand", on: index === slash.active })
					.key(cmd.id)
					.attr("role", "option")
					.attr("aria-selected", index === slash.active ? "true" : "false")
					.attr("tabindex", "-1")
					// Keeps the caret in the block: a click must not blur its editor.
					.on("mousedown", () => undefined, { preventDefault: true })
					.on("pointerenter", BlockEditorMessage.HoveredSlashCommand({ index }))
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

/** the old front's BlockContextMenu, opened by the handle: 4px right of it, level with it. */
export const ContextMenu = (h: Html.H<Message>, model: Model) => {
	const menu = model.menu;
	if (menu === null) return null;
	const items = menuItemsFor(model.blocks, menu.blockId);
	return [
		h.div
			.key("menu-scrim")
			.class("fixed inset-0 z-[999]")
			.on("mousedown", BlockEditorMessage.ClickedOutsideMenu()),
		kit
			.menu(h, { look: "blockEditor" })
			.key("block-menu")
			.style(
				menu.at === null
					? { position: "absolute", top: "5px", left: "50px", zIndex: "1000" }
					: {
							// Placed at the click; kit.menu keeps it inside the viewport.
							position: "fixed",
							top: `${menu.at.y}px`,
							left: `${menu.at.x}px`,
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
						kit
							.menuItem(h, { look: danger ? "blockDanger" : "block" })
							.key(item.id)
							.attr("role", "menuitem")
							.attr("disabled", disabled ? "" : undefined)
							.attr("data-active", i === menu.active ? "" : undefined)
							.on(
								"pointerenter",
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

/**
 * the old front's empty-page box and add-block bar (with the mobile button), as
 * the two children they are in the editor.
 */
export const addBlockControls = (
	h: Html.H<Message>,
	{ blocks, loose }: { blocks: number; loose: number },
	onNew: () => Message,
) =>
	[
		// the old front's empty-page box: the only way into a blank page.
		blocks === 0 &&
			loose === 0 &&
			kit
				.button(h, { look: "emptyBlock" })
				.key("empty")
				.on("click", onNew)
				.children(
					h.span
						.class("text-[14px] text-text-3")
						.children("This page is empty"),
					kit
						.buttonFace(h, { variant: "secondary", size: "sm" })
						.children("+ New block"),
				),
		// the old front's add-block bar and mobile floating button: both append.
		blocks > 0 && [
			kit
				.button(h, { look: "newBlockBar" })
				.key("new-block")
				.on("click", onNew)
				.children(
					h.span
						.class(
							"inline-flex items-center justify-center w-6 h-6 rounded-full border-[1.5px] border-border-mid text-[16px] leading-none shrink-0 transition-[border-color] duration-[var(--t)] ease-[var(--ease)] group-hover:border-accent",
						)
						.attr("aria-hidden", "true")
						.children("+"),
					h.span.children("New block"),
				),
			kit
				.button(h, { look: "fab" })
				.key("fab")
				.attr("aria-label", "Add block")
				.on("click", onNew)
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
	] as const;
