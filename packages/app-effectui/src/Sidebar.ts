import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { Effect, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { childrenOf, type PageSummary, Workspace } from "./domain.ts";
import { EmojiPicker } from "./EmojiPicker.ts";
import { PagesTag, WorkspacePages } from "./queries.ts";
import { AppRoute } from "./routes.ts";
import { SearchModal } from "./SearchModal.ts";
import { PageMove, PagePatch, ShellApi } from "./ShellApi.ts";
import { ShellChrome } from "./ShellChrome.ts";
import { LockedPageIds } from "./shellQueries.ts";
import { TemplatePicker } from "./TemplatePicker.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import { TrashModal } from "./TrashModal.ts";
import { WorkspaceBar } from "./WorkspaceBar.ts";

/** Where a dragged page lands relative to the row it is over. */
export const DropZone = Schema.Literals(["before", "after", "nest"]);
export type DropZone = typeof DropZone.Type;

/** Top ~30% of a row: before it; bottom ~30%: after; the middle: inside. */
export const zoneAt = (y: number, height: number): DropZone => {
	const ratio = height > 0 ? y / height : 0.5;
	return ratio < 0.3 ? "before" : ratio > 0.7 ? "after" : "nest";
};

const isUnder = (
	pages: ReadonlyArray<PageSummary>,
	id: string,
	ancestorId: string,
): boolean => {
	const parent = pages.find((p) => p.id === id)?.parentId ?? null;
	return parent === null
		? false
		: parent === ancestorId || isUnder(pages, parent, ancestorId);
};

/**
 * The move a drop asks for, as packages/app computes it: inside the target
 * (last of its children), or beside it. Null for a drop that changes nothing
 * or would put a page inside itself.
 */
export const placement = (
	pages: ReadonlyArray<PageSummary>,
	draggedId: string,
	overId: string,
	zone: DropZone,
): PageMove | null => {
	const dragged = pages.find((p) => p.id === draggedId);
	const target = pages.find((p) => p.id === overId);
	if (
		dragged === undefined ||
		target === undefined ||
		draggedId === overId ||
		isUnder(pages, overId, draggedId)
	)
		return null;
	const idsUnder = (parentId: string | null) =>
		childrenOf(pages, parentId)
			.map((p) => p.id)
			.filter((id) => id !== draggedId);
	if (zone === "nest")
		return {
			id: draggedId,
			fromParentId: dragged.parentId,
			parentId: overId,
			order: [...idsUnder(overId), draggedId],
		};
	const siblings = idsUnder(target.parentId);
	const at = siblings.indexOf(overId) + (zone === "after" ? 1 : 0);
	return {
		id: draggedId,
		fromParentId: dragged.parentId,
		parentId: target.parentId,
		order: [...siblings.slice(0, at), draggedId, ...siblings.slice(at)],
	};
};

const Action = Schema.Literals(["create", "update", "delete", "move"]);
const ACTION_TITLE = {
	create: "Failed to create page",
	update: "Failed to update page",
	delete: "Failed to delete page",
	move: "Failed to move page",
} as const;

export const SidebarMessage = UiSchema.TaggedEnum({
	ChangedFilter: { value: Schema.String },
	ToggledBranch: { pageId: Schema.String },
	ClickedMenu: { pageId: Schema.String },
	ClosedMenu: {},
	ClickedFavorite: { pageId: Schema.String, isFavorite: Schema.Boolean },
	ClickedIcon: { pageId: Schema.String },
	MeasuredIcon: {
		pageId: Schema.String,
		top: Schema.Number,
		left: Schema.Number,
	},
	PickedIcon: { icon: Schema.NullOr(Schema.String) },
	RequestedCloseIconPicker: {},
	ClickedDelete: { pageId: Schema.String },
	ClickedNewPage: {},
	PickedTemplate: { templateId: Schema.NullOr(Schema.String) },
	RequestedCloseTemplatePicker: {},
	StartedDrag: { pageId: Schema.String },
	DraggedOver: { pageId: Schema.String, zone: DropZone },
	DroppedPage: {
		draggedId: Schema.String,
		overId: Schema.String,
		zone: DropZone,
	},
	EndedDrag: {},
	ClickedHelp: {},
	ToggledCollapsed: {},
	SignedOutWorkspaceBar: {},
	OpenedOverlay: { overlay: Schema.Literals(["search", "trash"]) },
	ToggledSearch: {},
	ClosedOverlay: {},
	SucceededCreatePage: { pageId: Schema.String },
	SucceededDeletePage: { pageId: Schema.String },
	SucceededPageOp: {},
	FailedPageOp: { action: Action, reason: Schema.String },
});

export const SidebarEvents = UiSchema.TaggedEnum({
	RequestedTour: {},
	SignedOut: {},
});

const failed =
	(action: typeof Action.Type) => (e: { readonly message: string }) =>
		SidebarMessage.FailedPageOp({ action, reason: e.message });

export class CreatePage extends Command.Service<CreatePage>()(
	"notara/CreatePage",
	{
		args: {
			workspaceId: Schema.String,
			templateId: Schema.NullOr(Schema.String),
		},
		success: SidebarMessage,
		invalidates: () => [PagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, templateId }) =>
				api.createPage(workspaceId, templateId).pipe(
					Effect.match({
						onSuccess: (pageId) =>
							SidebarMessage.SucceededCreatePage({ pageId }),
						onFailure: failed("create"),
					}),
				);
		}),
	);
}

export class UpdatePage extends Command.Service<UpdatePage>()(
	"notara/UpdatePage",
	{
		args: {
			workspaceId: Schema.String,
			pageId: Schema.String,
			patch: PagePatch,
		},
		success: SidebarMessage,
		invalidates: () => [PagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, pageId, patch }) =>
				api.updatePage(workspaceId, pageId, patch).pipe(
					Effect.match({
						onSuccess: () => SidebarMessage.SucceededPageOp(),
						onFailure: failed("update"),
					}),
				);
		}),
	);
}

export class DeletePage extends Command.Service<DeletePage>()(
	"notara/DeletePage",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: SidebarMessage,
		invalidates: () => [PagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, pageId }) =>
				api.deletePage(workspaceId, pageId).pipe(
					Effect.match({
						onSuccess: () => SidebarMessage.SucceededDeletePage({ pageId }),
						onFailure: failed("delete"),
					}),
				);
		}),
	);
}

export class PlacePage extends Command.Service<PlacePage>()(
	"notara/PlacePage",
	{
		args: { workspaceId: Schema.String, move: PageMove },
		success: SidebarMessage,
		invalidates: () => [PagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, move }) =>
				api.placePage(workspaceId, move).pipe(
					Effect.match({
						onSuccess: () => SidebarMessage.SucceededPageOp(),
						onFailure: failed("move"),
					}),
				);
		}),
	);
}

const PAGE = "application/x-notara-page";
const IconRef = Html.ref("Sidebar.icon", "span");
const INDENT_STEP = 12;
const MAX_VISUAL_DEPTH = 6;

const MENU_ROW =
	"flex items-center gap-2.5 w-full bg-transparent border-none text-left px-2.5 py-2 text-[13px] rounded-md cursor-pointer [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)]";
const MENU_ICON = "w-4 text-center text-[13px] leading-none shrink-0";
const FOOTER_BUTTON =
	"flex items-center gap-2 bg-transparent border-none cursor-pointer px-2.5 py-1.5 text-[12.5px] text-text-sb-3 rounded-lg text-left transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)] hover:text-text-sb";
const FOOTER_GLYPH =
	"text-text-sb-3 text-[14px] w-4 text-center transition-[color] duration-[var(--t)] ease-[var(--ease)]";
const SECTION_LABEL =
	"text-[11px] font-medium text-text-sb-3 px-2 pt-2.5 pb-[3px] flex items-center gap-1";

const pageHref = (slug: string, pageId: string) =>
	AppRoute.print(AppRoute.Page({ params: { slug, pageId } }));

/**
 * The pages the tree shows: not deleted, and matching the filter if any,
 * with the ancestors of each match so it stays reachable.
 */
export const visiblePages = (
	pages: ReadonlyArray<PageSummary>,
	filter: string,
) => {
	const live = pages.filter((p) => !p.isDeleted);
	if (filter === "") return live;
	const byId = new Map(live.map((p) => [p.id, p]));
	const keep = new Set<string>();
	for (const p of live) {
		if (!p.title.toLowerCase().includes(filter.toLowerCase())) continue;
		for (
			let at: PageSummary | undefined = p;
			at !== undefined && !keep.has(at.id);
			at = at.parentId === null ? undefined : byId.get(at.parentId)
		)
			keep.add(at.id);
	}
	return live.filter((p) => keep.has(p.id));
};

/**
 * The workspace sidebar: switcher, search, filter, favorites, the page tree
 * (open, create, favorite, icon, delete, drag to reorder or nest) and the
 * footer. Rename is on the page title, as in packages/app.
 */
export const SidebarNoDeps = Html.component({
	name: "Sidebar",
	props: Schema.Struct({
		workspace: Workspace,
		pageId: Schema.NullOr(Schema.String),
		/** The mobile drawer is open (the shell owns it). */
		drawerOpen: Schema.Boolean,
		origin: Schema.String,
	}),
	model: Schema.Struct({
		filter: Schema.String,
		/** Branches the user folded; every branch starts open, as in the app. */
		folded: Schema.Array(Schema.String),
		menu: Schema.NullOr(Schema.String),
		iconPicker: Schema.NullOr(
			Schema.Struct({
				pageId: Schema.String,
				top: Schema.Number,
				left: Schema.Number,
			}),
		),
		choosingTemplate: Schema.Boolean,
		/** The search palette or Trash, opened from the chrome or the switcher. */
		overlay: Schema.NullOr(Schema.Literals(["search", "trash"])),
		dragging: Schema.NullOr(Schema.String),
		over: Schema.NullOr(
			Schema.Struct({ pageId: Schema.String, zone: DropZone }),
		),
		collapsed: Schema.Boolean,
	}),
	message: SidebarMessage,
	events: SidebarEvents,
	restore: false,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	queries: {
		pages: {
			query: WorkspacePages,
			args: ({ props }) => ({ workspaceId: props.workspace.id }),
		},
		locked: {
			query: LockedPageIds,
			args: ({ props }) => ({ workspaceId: props.workspace.id }),
		},
	},
}).make({
	init: () => ({
		filter: "",
		folded: [],
		menu: null,
		iconPicker: null,
		choosingTemplate: false,
		overlay: null,
		dragging: null,
		over: null,
		collapsed: false,
	}),
	update: {
		ChangedFilter: ($, { value }) => $.evolve({ filter: value }),
		ToggledBranch: ($, { pageId }) =>
			$.evolve({
				folded: (f) =>
					f.includes(pageId) ? f.filter((id) => id !== pageId) : [...f, pageId],
			}),
		ClickedMenu: ($, { pageId }) =>
			$.evolve({ menu: $.model.menu === pageId ? null : pageId }),
		ClosedMenu: ($) => $.evolve({ menu: null }),
		ClickedFavorite: ($, { pageId, isFavorite }) =>
			$.evolve({ menu: null }).run(
				UpdatePage.make({
					workspaceId: $.props.workspace.id,
					pageId,
					patch: { isFavorite },
				}),
			),
		ClickedIcon: ($, { pageId }) =>
			$.evolve({ menu: null }).run(
				HtmlCommand.measure(IconRef.at(pageId), (rect) =>
					Option.match(rect, {
						onNone: () => SidebarMessage.RequestedCloseIconPicker(),
						onSome: (r) =>
							SidebarMessage.MeasuredIcon({
								pageId,
								top: r.top + r.height + 4,
								left: r.left,
							}),
					}),
				),
			),
		MeasuredIcon: ($, picker) => $.evolve({ iconPicker: picker }),
		PickedIcon: ($, { icon }) =>
			$.model.iconPicker === null
				? $.model
				: $.evolve({ iconPicker: null }).run(
						UpdatePage.make({
							workspaceId: $.props.workspace.id,
							pageId: $.model.iconPicker.pageId,
							patch: { icon },
						}),
					),
		RequestedCloseIconPicker: ($) => $.evolve({ iconPicker: null }),
		ClickedDelete: ($, { pageId }) =>
			$.evolve({ menu: null }).run(
				DeletePage.make({ workspaceId: $.props.workspace.id, pageId }),
			),
		ClickedNewPage: ($) => $.evolve({ choosingTemplate: true }),
		PickedTemplate: ($, { templateId }) =>
			$.evolve({ choosingTemplate: false }).run(
				CreatePage.make({ workspaceId: $.props.workspace.id, templateId }),
			),
		RequestedCloseTemplatePicker: ($) => $.evolve({ choosingTemplate: false }),
		StartedDrag: ($, { pageId }) => $.evolve({ dragging: pageId, menu: null }),
		DraggedOver: ($, { pageId, zone }) =>
			$.model.over?.pageId === pageId && $.model.over.zone === zone
				? $.model
				: $.evolve({
						over: pageId === $.model.dragging ? null : { pageId, zone },
					}),
		DroppedPage: ($, { draggedId, overId, zone }) => {
			const done = $.evolve({ dragging: null, over: null });
			const move = AsyncResult.isSuccess($.queries.pages)
				? placement($.queries.pages.value, draggedId, overId, zone)
				: null;
			return move === null
				? done
				: done.run(PlacePage.make({ workspaceId: $.props.workspace.id, move }));
		},
		EndedDrag: ($) => $.evolve({ dragging: null, over: null }),
		ClickedHelp: ($) => $.emit(SidebarEvents.RequestedTour()),
		ToggledCollapsed: ($) => $.evolve({ collapsed: !$.model.collapsed }),
		SignedOutWorkspaceBar: ($) => $.emit(SidebarEvents.SignedOut()),
		OpenedOverlay: ($, { overlay }) => $.evolve({ overlay }),
		ToggledSearch: ($) =>
			$.evolve({ overlay: $.model.overlay === "search" ? null : "search" }),
		ClosedOverlay: ($) => $.evolve({ overlay: null }),
		SucceededCreatePage: ($, { pageId }) =>
			$.run(
				Router.push(
					AppRoute,
					AppRoute.Page({ params: { slug: $.props.workspace.slug, pageId } }),
				).pipe(Command.asNoop),
			),
		// The page the user was on is in the trash now: leave it.
		SucceededDeletePage: ($, { pageId }) =>
			pageId !== $.props.pageId
				? $.model
				: $.run(
						Router.push(
							AppRoute,
							AppRoute.Workspace({ params: { slug: $.props.workspace.slug } }),
						).pipe(Command.asNoop),
					),
		SucceededPageOp: ($) => $.model,
		FailedPageOp: ($, { action, reason }) =>
			$.send(
				ToastProvider,
				ToastMessage.Pushed({
					title: `${ACTION_TITLE[action]}: ${reason}`,
					kind: "error",
				}),
			),
	},
	subscriptions: ({ model }) => [
		HtmlSubscription.shortcuts([
			{ key: "\\", mod: true, message: SidebarMessage.ToggledCollapsed() },
			...(model.menu === null
				? []
				: [
						{
							key: "Escape",
							message: SidebarMessage.ClosedMenu(),
							whileTyping: true,
						},
					]),
		]),
	],
	view: (h, model) => {
		const { workspace, pageId: currentId } = h.props;
		const slug = workspace.slug;
		if (model.collapsed)
			return h.aside
				.class(
					"w-6 shrink-0 bg-sb border-r border-border-sb flex flex-col items-center pt-3 gap-1",
				)
				.attr("aria-label", "Sidebar (collapsed)")
				.children(
					h.button
						.class(
							"bg-transparent border-none cursor-pointer text-text-sb-3 text-[13px] px-[5px] py-[3px] rounded-lg transition-[color,background] duration-[var(--t)] ease-[var(--ease)] hover:bg-sb-2 hover:text-text-sb",
						)
						.attr("type", "button")
						.attr("title", "Expand sidebar (⌘\\)")
						.on("click", SidebarMessage.ToggledCollapsed())
						.children("»"),
				);

		const all = AsyncResult.isSuccess(h.queries.pages)
			? h.queries.pages.value
			: [];
		const shown = visiblePages(all, model.filter);
		const locked = new Set(
			AsyncResult.isSuccess(h.queries.locked) ? h.queries.locked.value : [],
		);
		const kids = (parentId: string | null) => childrenOf(shown, parentId);

		const menu = (page: PageSummary) =>
			h.div
				.class(
					"absolute right-0 top-full bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-lg)] min-w-[210px] p-1.5 z-[200] outline-none! flex flex-col gap-0.5 [animation:modal-pop_0.12s_var(--ease-spring)]",
				)
				.attr("role", "menu")
				.children(
					h.button
						.class(`${MENU_ROW} text-text-2 hover:bg-surface-3 hover:text-text`)
						.attr("type", "button")
						.attr("role", "menuitem")
						.on(
							"click",
							SidebarMessage.ClickedFavorite({
								pageId: page.id,
								isFavorite: !page.isFavorite,
							}),
						)
						.children(
							h.span.class(MENU_ICON).children(page.isFavorite ? "★" : "☆"),
							page.isFavorite ? "Remove from favorites" : "Add to favorites",
						),
					h.button
						.class(`${MENU_ROW} text-text-2 hover:bg-surface-3 hover:text-text`)
						.attr("type", "button")
						.attr("role", "menuitem")
						.on("click", SidebarMessage.ClickedIcon({ pageId: page.id }))
						.children(h.span.class(MENU_ICON).children("😀"), "Change icon"),
					h.div.attr("role", "separator").class("h-px bg-border my-1 -mx-1.5"),
					h.button
						.class(
							`${MENU_ROW} text-danger hover:bg-danger-dim hover:text-danger`,
						)
						.attr("type", "button")
						.attr("role", "menuitem")
						.on("click", SidebarMessage.ClickedDelete({ pageId: page.id }))
						.children(h.span.class(MENU_ICON).children("🗑"), "Delete"),
				);

		// Rows hold no components, so a row is a plain element (no requirement).
		const plainRow = () => h.div.children("");
		const node = (
			page: PageSummary,
			depth: number,
		): ReturnType<typeof plainRow> => {
			const children = kids(page.id);
			const open = !model.folded.includes(page.id);
			const zone = model.over?.pageId === page.id ? model.over.zone : null;
			const visualDepth = Math.min(depth, MAX_VISUAL_DEPTH);
			return h.div
				.key(page.id)
				.class(
					depth > 0
						? "relative before:content-[''] before:absolute before:left-[7px] before:top-0 before:bottom-0 before:w-px before:bg-border-sb"
						: "",
				)
				.style({
					paddingLeft: `${visualDepth * INDENT_STEP + Math.max(0, depth - MAX_VISUAL_DEPTH) * 2}px`,
					position: "relative",
					opacity: model.dragging === page.id ? "0.3" : "1",
				})
				.attr("role", "treeitem")
				.attr("aria-expanded", children.length > 0 ? String(open) : undefined)
				.children(
					h.div
						.class(
							`group relative flex items-center gap-0.5 min-h-[28px] pointer-coarse:min-h-[44px] px-1 rounded-lg text-[13px] text-text-sb-2 cursor-pointer transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)] hover:text-text-sb${zone === null ? "" : zone === "nest" ? " bg-accent-dim rounded-lg shadow-[0_0_0_2px_var(--accent-mid)]" : " bg-sb-2 rounded-lg"}`,
						)
						.attr("data-part", "branch-control")
						.attr("data-selected", page.id === currentId ? "" : undefined)
						.dropTarget({ accepts: [PAGE], dropEffect: "move" })
						.on("dragover", ({ y, height }) =>
							SidebarMessage.DraggedOver({
								pageId: page.id,
								zone: zoneAt(y, height),
							}),
						)
						.on("drop", ({ data, y, height }) => {
							const draggedId = data[PAGE];
							return draggedId === undefined
								? undefined
								: SidebarMessage.DroppedPage({
										draggedId,
										overId: page.id,
										zone: zoneAt(y, height),
									});
						})
						.children(
							zone === "before" &&
								h.div.class(
									"absolute left-1 right-1 top-0 h-0.5 bg-accent rounded z-[5] pointer-events-none",
								),
							zone === "after" &&
								h.div.class(
									"absolute left-1 right-1 bottom-0 h-0.5 bg-accent rounded z-[5] pointer-events-none",
								),
							h.div
								.class(
									"flex items-center justify-center w-4 h-4 cursor-grab opacity-0 transition-opacity duration-[var(--t)] ease-[var(--ease)] shrink-0 rounded-sm text-text-sb-3 text-[10px] leading-none select-none group-hover:opacity-100 hover:bg-sb-3 hover:text-text-sb-2 active:cursor-grabbing",
								)
								.attr("title", "Drag to move")
								.draggable({ [PAGE]: page.id })
								.on(
									"dragstart",
									SidebarMessage.StartedDrag({ pageId: page.id }),
								)
								.on("dragend", SidebarMessage.EndedDrag())
								.children("⋮⋮"),
							h.button
								.class(
									"inline-flex items-center justify-center w-3.5 h-3.5 p-0 bg-transparent border-none text-[8px] text-text-sb-3 cursor-pointer transition-[transform,color] duration-[var(--t)] ease-[var(--ease)] shrink-0 rounded-sm data-[state=open]:rotate-90 data-[state=closed]:rotate-0 hover:text-text-sb-2 hover:bg-sb-2",
								)
								.attr("type", "button")
								.attr("data-state", open ? "open" : "closed")
								.attr("aria-label", open ? "Collapse" : "Expand")
								.on("click", SidebarMessage.ToggledBranch({ pageId: page.id }))
								.children("▶"),
							h.span
								.class(
									"text-[13px] leading-none shrink-0 cursor-pointer w-[18px] text-center",
								)
								.attr("title", "Change icon")
								.ref(IconRef.at(page.id))
								.on("click", SidebarMessage.ClickedIcon({ pageId: page.id }))
								.children(page.icon || "📄"),
							h.a
								.class(
									"flex-1 overflow-hidden text-ellipsis whitespace-nowrap tracking-[-0.005em] text-inherit no-underline",
								)
								.attr("href", pageHref(slug, page.id))
								.attr(
									"aria-current",
									page.id === currentId ? "page" : undefined,
								)
								.children(page.title || "Untitled"),
							locked.has(page.id) &&
								h.span
									.class("page-lock-mini")
									.attr("title", "Restricted page")
									.attr("aria-label", "Restricted")
									.children("🔒"),
							page.isFavorite &&
								h.span
									.class(
										"bg-transparent border-none cursor-pointer text-text-sb-3 text-[13px] px-[3px] ml-auto transition-[color] duration-[var(--t)] ease-[var(--ease)] group-hover:visible hover:text-star data-[active=true]:visible data-[active=true]:text-star invisible",
									)
									.attr("data-active", "true")
									.attr("aria-label", "Favorited")
									.children("★"),
							h.button
								.class(
									`bg-transparent border-none cursor-pointer text-text-sb-3 px-1 py-px pointer-coarse:px-3 pointer-coarse:py-2.5 text-[14px] leading-none rounded ml-auto opacity-0 pointer-coarse:opacity-100 transition-opacity duration-[var(--t)] ease-[var(--ease)] shrink-0 group-hover:opacity-100 focus:opacity-100 hover:bg-sb-3 hover:text-text-sb${model.menu === page.id ? " opacity-100" : ""}`,
								)
								.attr("type", "button")
								.attr("title", "More actions")
								.attr("aria-haspopup", "menu")
								.attr("aria-expanded", String(model.menu === page.id))
								.on("click", SidebarMessage.ClickedMenu({ pageId: page.id }))
								.children("⋯"),
							model.menu === page.id && menu(page),
						),
					open &&
						children.length > 0 &&
						h.div
							.attr("role", "group")
							.children(children.map((child) => node(child, depth + 1))),
				);
		};

		const favorites = shown.filter((p) => p.isFavorite);
		const roots = kids(null);

		// The overlays sit next to the aside, as in the app: on a phone the aside
		// is a transformed drawer, and a fixed overlay inside it would be laid
		// out in the drawer instead of the viewport.
		return h.div.class("contents").children(
			h.aside
				.attr("data-sidebar", "true")
				.class(
					`sidebar bg-sb border-r border-border-sb flex flex-col shrink-0 relative min-w-[200px] max-w-[480px]${h.props.drawerOpen ? " sidebar--open" : ""}`,
				)
				.style({ width: "260px" })
				.children(
					h.div.class("order-0").children(
						WorkspaceBar(h, {
							props: { slug, origin: h.props.origin },
							onEmit: {
								SignedOut: () => SidebarMessage.SignedOutWorkspaceBar(),
								OpenedTrash: () =>
									SidebarMessage.OpenedOverlay({ overlay: "trash" }),
							},
							slots: {
								trailing: h.button
									.class(
										"shrink-0 bg-transparent border-none cursor-pointer text-text-sb-3 text-[15px] w-7 h-7 flex items-center justify-center rounded transition-[color,background] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)] hover:text-text-sb max-[880px]:hidden",
									)
									.attr("type", "button")
									.attr("title", "Collapse sidebar (⌘\\)")
									.attr("aria-label", "Collapse sidebar")
									.on("click", SidebarMessage.ToggledCollapsed())
									.children("«"),
							},
						}),
					),
					ShellChrome(h, {
						props: { searching: model.overlay === "search" },
						onEmit: {
							FilteredPages: ({ value }) =>
								SidebarMessage.ChangedFilter({ value }),
							OpenedSearch: () =>
								SidebarMessage.OpenedOverlay({ overlay: "search" }),
							ToggledSearch: () => SidebarMessage.ToggledSearch(),
							ClosedSearch: () => SidebarMessage.ClosedOverlay(),
						},
						slots: {
							footer: [
								h.button
									.class(FOOTER_BUTTON)
									.attr("type", "button")
									.attr("data-new-page", "")
									.on("click", SidebarMessage.ClickedNewPage())
									.children(
										h.span
											.class(FOOTER_GLYPH)
											.attr("aria-hidden", "true")
											.children("+"),
										"New page",
									),
								h.button
									.class(FOOTER_BUTTON)
									.attr("type", "button")
									.attr("title", "Help / Onboarding tour")
									.on("click", SidebarMessage.ClickedHelp())
									.children(
										h.span
											.class(FOOTER_GLYPH)
											.attr("aria-hidden", "true")
											.children("?"),
										"Help",
									),
							],
						},
					}),
					h.nav
						.attr("aria-label", "Pages")
						.class(
							"order-2 flex-1 overflow-y-auto overflow-x-hidden px-1.5 pt-0.5 pb-3.5 [&::-webkit-scrollbar]:w-[3px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-sb-3 [&::-webkit-scrollbar-thumb]:rounded-sm [&::-webkit-scrollbar-thumb:hover]:bg-sb-4",
						)
						.children(
							favorites.length > 0 &&
								h.div.class(SECTION_LABEL).children("Favorites"),
							favorites.length > 0 &&
								h.div.class("flex flex-col").children(
									favorites.map((page) =>
										h.a
											.key(`fav-${page.id}`)
											.class(
												`relative px-1 cursor-pointer rounded-lg text-[13px] text-text-sb-2 flex items-center gap-0.5 min-h-[28px] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)] hover:text-text-sb no-underline ${currentId === page.id ? "bg-sb-3! text-text-sb! font-medium!" : ""}`,
											)
											.attr("href", pageHref(slug, page.id))
											.children(
												h.span.class("w-2"),
												h.span
													.class(
														"text-[13px] leading-none shrink-0 cursor-pointer w-[18px] text-center",
													)
													.children(page.icon || "📄"),
												h.span
													.class(
														"flex-1 overflow-hidden text-ellipsis whitespace-nowrap tracking-[-0.005em]",
													)
													.children(page.title || "Untitled"),
											),
									),
								),
							favorites.length > 0 &&
								h.div.class(`${SECTION_LABEL} mt-1.5`).children("Pages"),
							AsyncResult.match(h.queries.pages, {
								onInitial: () =>
									h.div
										.class("px-2 py-3 text-text-sb-3 text-[12px]")
										.attr("aria-busy", "true")
										.children("Loading…"),
								onFailure: () =>
									h.div
										.class("px-2 py-3 text-danger text-[12px]")
										.attr("role", "alert")
										.children("Could not load pages"),
								onSuccess: () =>
									roots.length === 0
										? h.div
												.class(
													"px-2.5 py-3.5 text-text-sb-3 text-[12.5px] flex flex-col gap-2 items-start leading-relaxed",
												)
												.children(
													h.div.children("No pages yet"),
													h.button
														.class(
															"px-3 py-[5px] bg-accent text-white border-none rounded-lg cursor-pointer text-[12px] font-medium transition-opacity duration-[var(--t)] ease-[var(--ease)] hover:opacity-[0.88]",
														)
														.attr("type", "button")
														.on("click", SidebarMessage.ClickedNewPage())
														.children("+ New page"),
												)
										: h.div
												.attr("role", "tree")
												.attr("aria-label", "Pages")
												.children(roots.map((page) => node(page, 0))),
							}),
						),
					model.menu !== null &&
						h.div
							.class("fixed inset-0 z-[199]")
							.on("mousedown", SidebarMessage.ClosedMenu()),
					model.iconPicker !== null &&
						EmojiPicker(h, {
							key: model.iconPicker.pageId,
							props: { top: model.iconPicker.top, left: model.iconPicker.left },
							onEmit: {
								Picked: ({ emoji }) =>
									SidebarMessage.PickedIcon({ icon: emoji }),
								RequestedClose: () => SidebarMessage.RequestedCloseIconPicker(),
							},
						}),
				),
			model.overlay === "search" &&
				SearchModal(h, {
					key: "search",
					props: { workspaceId: workspace.id, slug },
					onEmit: { Closed: () => SidebarMessage.ClosedOverlay() },
				}),
			model.overlay === "trash" &&
				TrashModal(h, {
					props: { workspaceId: workspace.id },
					onEmit: { Closed: () => SidebarMessage.ClosedOverlay() },
				}),
			model.choosingTemplate &&
				TemplatePicker(h, {
					props: { workspaceId: workspace.id },
					onEmit: {
						Picked: ({ templateId }) =>
							SidebarMessage.PickedTemplate({ templateId }),
						RequestedClose: () => SidebarMessage.RequestedCloseTemplatePicker(),
					},
				}),
		);
	},
});

export const Sidebar = SidebarNoDeps.pipe(
	Component.provide([
		WorkspacePages.layer,
		LockedPageIds.layer,
		CreatePage.layer,
		UpdatePage.layer,
		DeletePage.layer,
		PlacePage.layer,
	]),
);
