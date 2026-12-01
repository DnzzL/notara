import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { isDirty, parseViewConfig, serializeViewConfig } from "#view-config";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
	type ViewState,
} from "./DatabaseProvider.ts";
import { DbApi } from "./DbApi.ts";
import {
	DatabaseSummary,
	NewView,
	RecordsTag,
	SavedView,
	ViewPatch,
} from "./dbDomain.ts";
import { DatabaseRows } from "./dbQueries.ts";
import { ui } from "./dbUi.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

// packages/app's db/ViewSwitcher: pick a saved view, save the working state
// into it or as a new one, reset it, rename, delete, make it the default.

export const ViewSwitcherMessage = UiSchema.TaggedEnum({
	ClickedTrigger: {},
	PickedView: { view: Schema.NullOr(SavedView) },
	ClickedDefault: { view: SavedView },
	ClickedRename: { view: SavedView },
	ChangedRename: { value: Schema.String },
	PressedRenameKey: { key: Schema.String },
	BlurredRename: {},
	ClickedDelete: { id: Schema.String },
	ConfirmedDelete: {},
	CancelledDelete: {},
	ClickedSave: {},
	ClickedReset: {},
	ClickedSaveAs: {},
	ChangedSaveName: { value: Schema.String },
	PressedSaveKey: { key: Schema.String },
	BlurredSaveName: {},
	CreatedView: { view: SavedView },
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Msg = ViewSwitcherMessage;

const done = Effect.match({
	onSuccess: () => Msg.SucceededWrite(),
	onFailure: (e: { readonly message: string }) =>
		Msg.FailedWrite({ reason: e.message }),
});

export class CreateView extends Command.Service<CreateView>()(
	"notara/CreateView",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			view: NewView,
		},
		success: ViewSwitcherMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, view }) =>
				api.createView(workspaceId, databaseId, view).pipe(
					Effect.match({
						onSuccess: (view) => Msg.CreatedView({ view }),
						onFailure: (e) => Msg.FailedWrite({ reason: e.message }),
					}),
				);
		}),
	);
}

export class UpdateView extends Command.Service<UpdateView>()(
	"notara/UpdateView",
	{
		args: { workspaceId: Schema.String, id: Schema.String, patch: ViewPatch },
		success: ViewSwitcherMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, id, patch }) =>
				api.updateView(workspaceId, id, patch).pipe(done);
		}),
	);
}

export class DeleteView extends Command.Service<DeleteView>()(
	"notara/DeleteView",
	{
		args: { workspaceId: Schema.String, id: Schema.String },
		success: ViewSwitcherMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, id }) =>
				api.deleteView(workspaceId, id).pipe(done);
		}),
	);
}

/** The working state as a saved view stores it. */
export const configOf = (state: ViewState) =>
	serializeViewConfig({
		filters: [...state.filters],
		sorts: [...state.sorts],
		boardHidden: [...state.boardHidden],
	});

/** Has the working state left the saved view it started from? */
export const isViewDirty = (view: SavedView, state: ViewState) =>
	isDirty(view.config, parseViewConfig(configOf(state))) ||
	view.groupByFieldId !== state.groupByFieldId;

const RenameInput = Html.ref("ViewRenameInput", "input");
const SaveNameInput = Html.ref("ViewSaveNameInput", "input");
const silent = () => Component.noop;
const focusRename = HtmlCommand.focus(RenameInput, silent);
const focusSaveName = HtmlCommand.focus(SaveNameInput, silent);

const GridIcon = <M>(h: Html.H<M>, opacity?: number) =>
	h.svg
		.attr("width", "14")
		.attr("height", "14")
		.attr("viewBox", "0 0 16 16")
		.attr("fill", "currentColor")
		.style(opacity === undefined ? {} : { opacity: String(opacity) })
		.children(
			...[
				["1", "1"],
				["9", "1"],
				["1", "9"],
				["9", "9"],
			].map(([x, y]) =>
				h.rect
					.attr("x", x!)
					.attr("y", y!)
					.attr("width", "6")
					.attr("height", "6")
					.attr("rx", "1"),
			),
		);

/** A saved view's icon: a board's top row is one wide bar. */
const ViewIcon = <M>(h: Html.H<M>, type: SavedView["type"]) =>
	h.svg
		.attr("width", "14")
		.attr("height", "14")
		.attr("viewBox", "0 0 16 16")
		.attr("fill", "currentColor")
		.style({ opacity: "0.6" })
		.children(
			type === "board"
				? h.rect
						.attr("x", "1")
						.attr("y", "1")
						.attr("width", "14")
						.attr("height", "6")
						.attr("rx", "1")
				: h.rect
						.attr("x", "1")
						.attr("y", "1")
						.attr("width", "6")
						.attr("height", "6")
						.attr("rx", "1"),
			h.rect
				.attr("x", "1")
				.attr("y", "9")
				.attr("width", "6")
				.attr("height", "6")
				.attr("rx", "1"),
			h.rect
				.attr("x", "9")
				.attr("y", "9")
				.attr("width", "6")
				.attr("height", "6")
				.attr("rx", "1"),
		);

const PathIcon = <M>(
	h: Html.H<M>,
	paths: ReadonlyArray<string>,
	width: string,
	opacity: string,
) =>
	h.svg
		.attr("width", "14")
		.attr("height", "14")
		.attr("viewBox", "0 0 16 16")
		.attr("fill", "none")
		.style({ opacity })
		.children(
			paths.map((d) =>
				h.path
					.key(d)
					.attr("d", d)
					.attr("stroke", "currentColor")
					.attr("stroke-width", width)
					.attr("stroke-linecap", "round")
					.attr("stroke-linejoin", "round"),
			),
		);

const SEPARATOR = {
	height: "1px",
	background: "var(--border)",
	margin: "3px 8px",
} as const;
const INPUT = {
	border: "1px solid var(--accent)",
	borderRadius: "4px",
	outline: "none",
	fontSize: "13px",
} as const;
const MENU_ITEM = (active: boolean) =>
	`${ui.menuItem(active)} rounded-none data-[active]:bg-surface-3`;

export const ViewSwitcherNoDeps = Html.component({
	name: "ViewSwitcher",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Struct({
		open: Schema.Boolean,
		/** The view being renamed and its draft name. */
		renaming: Schema.NullOr(
			Schema.Struct({ id: Schema.String, name: Schema.String }),
		),
		/** The "Save as view" name; null while that row is a button. */
		saveName: Schema.NullOr(Schema.String),
		/** A delete waits for a second click (inline, in place of confirm). */
		deleting: Schema.NullOr(Schema.String),
	}),
	message: ViewSwitcherMessage,
	reads: {
		provider: DatabaseProvider,
		toasts: { owner: ToastProvider, optional: true },
	},
	restore: false,
	queries: {
		contents: {
			query: DatabaseRows,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				databaseId: props.database.id,
			}),
		},
	},
}).make({
	init: () => ({ open: false, renaming: null, saveName: null, deleting: null }),
	update: ($, message) => {
		const { workspaceId, database } = $.props;
		const state = $.reads.provider;
		const views = AsyncResult.isSuccess($.queries.contents)
			? $.queries.contents.value.views
			: [];
		const active = views.find((v) => v.id === state.viewId);
		const closed = {
			open: false,
			renaming: null,
			saveName: null,
			deleting: null,
		};
		const pick = (view: SavedView | null) =>
			$.evolve(closed).send(
				DatabaseProvider,
				DatabaseProviderMessage.PickedView({ view }),
			);
		const rename = () => {
			const r = $.model.renaming;
			const name = r?.name.trim() ?? "";
			return r === null || name === ""
				? $.model
				: $.evolve({ renaming: null }).run(
						UpdateView.make({ workspaceId, id: r.id, patch: { name } }),
					);
		};
		const saveAs = () => {
			const name = $.model.saveName?.trim() ?? "";
			return name === ""
				? $.model
				: $.evolve(closed).run(
						CreateView.make({
							workspaceId,
							databaseId: database.id,
							view: {
								name,
								type: state.viewType,
								groupByFieldId: state.groupByFieldId,
								config: configOf(state),
							},
						}),
					);
		};
		return Msg.match(message, {
			ClickedTrigger: () =>
				$.model.open ? $.evolve(closed) : $.evolve({ open: true }),
			PickedView: ({ view }) => pick(view),
			// The server clears the previous default.
			ClickedDefault: ({ view }) =>
				$.run(
					UpdateView.make({
						workspaceId,
						id: view.id,
						patch: { isDefault: !view.isDefault },
					}),
				),
			ClickedRename: ({ view }) =>
				$.evolve({
					renaming: { id: view.id, name: view.name },
					deleting: null,
				}).run(focusRename),
			ChangedRename: ({ value }) =>
				$.model.renaming === null
					? $.model
					: $.evolve({ renaming: { ...$.model.renaming, name: value } }),
			PressedRenameKey: ({ key }) =>
				key === "Enter"
					? rename()
					: key === "Escape"
						? $.evolve({ renaming: null })
						: $.model,
			BlurredRename: () => rename(),
			ClickedDelete: ({ id }) => $.evolve({ deleting: id }),
			CancelledDelete: () => $.evolve({ deleting: null }),
			ConfirmedDelete: () => {
				const id = $.model.deleting;
				if (id === null) return $.model;
				const next = $.evolve({ deleting: null }).run(
					DeleteView.make({ workspaceId, id }),
				);
				return id === state.viewId
					? next.send(
							DatabaseProvider,
							DatabaseProviderMessage.PickedView({ view: null }),
						)
					: next;
			},
			ClickedSave: () =>
				active === undefined
					? $.model
					: $.evolve(closed).run(
							UpdateView.make({
								workspaceId,
								id: active.id,
								patch: {
									config: configOf(state),
									groupByFieldId: state.groupByFieldId,
									type: state.viewType,
								},
							}),
						),
			ClickedReset: () => (active === undefined ? $.model : pick(active)),
			ClickedSaveAs: () => $.evolve({ saveName: "" }).run(focusSaveName),
			ChangedSaveName: ({ value }) => $.evolve({ saveName: value }),
			PressedSaveKey: ({ key }) =>
				key === "Enter"
					? saveAs()
					: key === "Escape"
						? $.evolve({ saveName: null })
						: $.model,
			BlurredSaveName: () => saveAs(),
			CreatedView: ({ view }) =>
				$.send(DatabaseProvider, DatabaseProviderMessage.PickedView({ view })),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't save the view: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const state = h.reads.provider;
		const views = AsyncResult.isSuccess(h.queries.contents)
			? h.queries.contents.value.views
			: [];
		const active = views.find((v) => v.id === state.viewId);
		const dirty = active !== undefined && isViewDirty(active, state);

		const actions = (view: SavedView) =>
			model.deleting === view.id
				? h.div
						.class(
							"flex items-center gap-1 absolute right-1 top-1/2 -translate-y-1/2 bg-surface rounded border border-border shadow-sm px-1",
						)
						.children(
							h.span.class("text-[12px] text-text-2 px-1").children("Delete?"),
							h.button
								.attr("type", "button")
								.attr("role", "menuitem")
								.class(`${ui.viewAction} hover:text-danger`)
								.attr("aria-label", `Delete view ${view.name}`)
								.on("click", Msg.ConfirmedDelete())
								.children("Yes"),
							h.button
								.attr("type", "button")
								.attr("role", "menuitem")
								.class(ui.viewAction)
								.attr("aria-label", "Keep view")
								.on("click", Msg.CancelledDelete())
								.children("No"),
						)
				: h.div
						.class(
							"hidden group-hover/view:flex group-focus-within/view:flex items-center gap-0.5 absolute right-1 top-1/2 -translate-y-1/2 bg-surface rounded border border-border shadow-sm",
						)
						.children(
							h.button
								.attr("type", "button")
								.attr("role", "menuitem")
								.class(`${ui.viewAction} hover:text-accent`)
								.attr(
									"title",
									view.isDefault ? "Remove default" : "Set as default view",
								)
								.attr(
									"aria-label",
									`${view.isDefault ? "Remove default" : "Set as default view"}: ${view.name}`,
								)
								.on("click", Msg.ClickedDefault({ view }))
								.children(view.isDefault ? "★" : "☆"),
							h.button
								.attr("type", "button")
								.attr("role", "menuitem")
								.class(ui.viewAction)
								.attr("title", "Rename view")
								.attr("aria-label", `Rename view ${view.name}`)
								.on("click", Msg.ClickedRename({ view }))
								.children("✏️"),
							h.button
								.attr("type", "button")
								.attr("role", "menuitem")
								.class(`${ui.viewAction} hover:text-danger`)
								.attr("title", "Delete view")
								.attr("aria-label", `Delete view ${view.name}…`)
								.on("click", Msg.ClickedDelete({ id: view.id }))
								.children("🗑️"),
						);

		const row = (view: SavedView) =>
			h.div
				.key(view.id)
				.class("flex items-center group/view relative")
				.children(
					model.renaming?.id === view.id
						? h.input
								.ref(RenameInput)
								.attr("type", "text")
								.attr("name", "view-rename")
								.attr("aria-label", "View name")
								.value(model.renaming.name)
								.on("input", ({ value }) => Msg.ChangedRename({ value }))
								.on("keydown", ({ key }) => Msg.PressedRenameKey({ key }))
								.on("blur", Msg.BlurredRename())
								.style({
									...INPUT,
									flex: "1",
									margin: "2px 3px",
									padding: "2px 6px",
								})
						: h.button
								.attr("type", "button")
								.attr("role", "menuitem")
								.class(MENU_ITEM(view.id === state.viewId))
								.on("click", Msg.PickedView({ view }))
								.children(
									ViewIcon(h, view.type),
									h.span
										.class("truncate")
										.style({ maxWidth: "100px" })
										.children(view.name),
									view.isDefault &&
										h.span
											.style({
												color: "var(--accent)",
												fontSize: "13px",
												lineHeight: "1",
											})
											.attr("title", "Default view")
											.children("★"),
								),
					model.renaming?.id !== view.id && actions(view),
				);

		const menu = h.div
			.class(ui.menu)
			.style({ maxHeight: "320px", overflowY: "auto" })
			.attr("role", "menu")
			.children(
				h.button
					.key("all")
					.attr("type", "button")
					.attr("role", "menuitem")
					.class(MENU_ITEM(active === undefined))
					.on("click", Msg.PickedView({ view: null }))
					.children(GridIcon(h, 0.6), h.span.children("All")),
				views.length > 0 && h.div.key("sep-views").style(SEPARATOR),
				...views.map(row),
				h.div.key("sep-actions").style(SEPARATOR),
				dirty &&
					h.button
						.key("save")
						.attr("type", "button")
						.attr("role", "menuitem")
						.class(MENU_ITEM(false))
						.on("click", Msg.ClickedSave())
						.children(
							PathIcon(h, ["M3 10l3 3 7-8"], "2", "0.6"),
							h.span.children("Save"),
						),
				dirty &&
					h.button
						.key("reset")
						.attr("type", "button")
						.attr("role", "menuitem")
						.class(MENU_ITEM(false))
						.on("click", Msg.ClickedReset())
						.children(
							PathIcon(
								h,
								[
									"M2 8a6 6 0 019.9-4.9M14 8a6 6 0 01-9.9 4.9",
									"M12 2l1.9 4.2-4.2 1",
								],
								"1.5",
								"0.6",
							),
							h.span.children("Reset"),
						),
				dirty && h.div.key("sep-save").style(SEPARATOR),
				model.saveName === null
					? h.button
							.key("save-as")
							.attr("type", "button")
							.attr("role", "menuitem")
							.class(MENU_ITEM(false))
							.on("click", Msg.ClickedSaveAs())
							.children(
								PathIcon(h, ["M8 2v12M2 8h12"], "2", "0.5"),
								h.span.children("Save as view"),
							)
					: h.div
							.key("save-as")
							.style({ padding: "4px 8px" })
							.children(
								h.input
									.ref(SaveNameInput)
									.attr("type", "text")
									.attr("name", "view-save-name")
									.attr("aria-label", "View name")
									.attr("placeholder", "View name...")
									.value(model.saveName)
									.on("input", ({ value }) => Msg.ChangedSaveName({ value }))
									.on("keydown", ({ key }) => Msg.PressedSaveKey({ key }))
									.on("blur", Msg.BlurredSaveName())
									.style({ ...INPUT, width: "100%", padding: "4px 6px" }),
							),
			);

		return h.div
			.style({ position: "relative", display: "inline-block" })
			.children(
				h.button
					.attr("type", "button")
					.class(ui.ghostInk)
					.attr("title", "Switch view")
					.attr("aria-expanded", model.open ? "true" : "false")
					.on("click", Msg.ClickedTrigger())
					.children(
						GridIcon(h),
						h.span.style({ fontWeight: "500" }).children(
							active?.name ?? "All",
							dirty &&
								h.span
									.style({
										color: "var(--accent)",
										fontSize: "11px",
										marginLeft: "4px",
									})
									.attr("title", "Unsaved changes")
									.children("●"),
						),
						h.svg
							.attr("width", "10")
							.attr("height", "10")
							.attr("viewBox", "0 0 16 16")
							.attr("fill", "currentColor")
							.style({ opacity: "0.5" })
							.children(
								h.path
									.attr("d", "M4 6l4 4 4-4")
									.attr("stroke", "currentColor")
									.attr("stroke-width", "2")
									.attr("fill", "none")
									.attr("stroke-linecap", "round")
									.attr("stroke-linejoin", "round"),
							),
					),
				model.open && menu,
			);
	},
});

export const ViewSwitcher = ViewSwitcherNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(CreateView.layer, UpdateView.layer, DeleteView.layer),
	),
);
