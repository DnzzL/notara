import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { fieldTypeSpec } from "@notara/shared";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { buttonClass } from "./appUi.ts";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
} from "./DatabaseProvider.ts";
import { DbApi } from "./DbApi.ts";
import { CellDisplay } from "./dbCells.ts";
import {
	DatabaseSummary,
	type Field,
	RecordsTag,
	type Row,
} from "./dbDomain.ts";
import {
	namesOf,
	PICKED,
	pickChoice,
	pickerView,
	pickItems,
	sourcesOf,
	stepPick,
} from "./dbEditors.ts";
import { DatabaseRows } from "./dbQueries.ts";
import { COMPACT } from "./dbStrip.ts";
import { cellEditorStyle, ui } from "./dbUi.ts";
import { PagesTag, WorkspacePages } from "./queries.ts";
import { AppRoute } from "./routes.ts";
import { WorkspaceMembers } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

// packages/app's RecordPanel: the side sheet a record opens in, its title and
// every property editable, and the record's page.

/**
 * Where a record's page is: its page, created first when it has none
 * ("Open as page"), in the workspace the user is in. The table, the board and
 * the panel issue it and push the route it answers.
 */
export class GoToRecordPage extends Command.Service<GoToRecordPage>()(
	"notara/GoToRecordPage",
	{
		args: {
			workspaceId: Schema.String,
			recordId: Schema.String,
			pageId: Schema.NullOr(Schema.String),
		},
		success: Schema.Struct({ slug: Schema.String, pageId: Schema.String }),
		error: Schema.String,
		invalidates: () => [RecordsTag, PagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, recordId, pageId }) =>
				Effect.gen(function* () {
					const id =
						pageId ?? (yield* api.openRecordAsPage(workspaceId, recordId));
					// The workspace the user is in, from the address (/w/:slug/…).
					const slug = yield* Effect.sync(
						() => window.location.pathname.match(/^\/w\/([^/]+)/)?.[1] ?? "",
					);
					return { slug, pageId: id };
				}).pipe(Effect.mapError((e) => e.message));
		}),
	);
}

/** Issues GoToRecordPage; `opened` is the caller's message for the answer. */
export const goToRecordPage = <M>(
	args: {
		readonly workspaceId: string;
		readonly recordId: string;
		readonly pageId: string | null;
	},
	opened: (route: { slug: string; pageId: string }) => M,
	failed: (reason: string) => M,
) =>
	GoToRecordPage.make(args).pipe(
		Command.match({ onSuccess: opened, onFailure: failed }),
	);

/** The route push that follows GoToRecordPage. */
export const pushPage = (slug: string, pageId: string) =>
	Router.push(AppRoute, AppRoute.Page({ params: { slug, pageId } })).pipe(
		Command.asNoop,
	);

export const RecordPanelMessage = UiSchema.TaggedEnum({
	Closed: {},
	ChangedTitle: { value: Schema.String },
	PressedTitleKey: { key: Schema.String },
	BlurredTitle: {},
	ClickedValue: { fieldId: Schema.String },
	ChangedDraft: { value: Schema.String },
	PressedKey: { key: Schema.String },
	BlurredEditor: {},
	PickedItem: { index: Schema.Number },
	ClickedOpenPage: {},
	OpenedPage: { slug: Schema.String, pageId: Schema.String },
	ChangedCompact: { compact: Schema.Boolean },
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Msg = RecordPanelMessage;

const done = Effect.match({
	onSuccess: () => Msg.SucceededWrite(),
	onFailure: (e: { readonly message: string }) =>
		Msg.FailedWrite({ reason: e.message }),
});

export class SaveRecordValue extends Command.Service<SaveRecordValue>()(
	"notara/SaveRecordValue",
	{
		args: {
			workspaceId: Schema.String,
			recordId: Schema.String,
			fieldId: Schema.String,
			value: Schema.String,
			/** The field's options with a new one, written first ("Create …"). */
			options: Schema.optional(Schema.Array(Schema.String)),
		},
		success: RecordPanelMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, recordId, fieldId, value, options }) =>
				(options === undefined
					? Effect.void
					: api.updateField(workspaceId, fieldId, { options })
				).pipe(
					Effect.andThen(api.setValue(workspaceId, recordId, fieldId, value)),
					done,
				);
		}),
	);
}

export class RenameRecordTitle extends Command.Service<RenameRecordTitle>()(
	"notara/RenameRecordTitle",
	{
		args: {
			workspaceId: Schema.String,
			recordId: Schema.String,
			title: Schema.String,
		},
		success: RecordPanelMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, recordId, title }) =>
				api.renameRecord(workspaceId, recordId, title).pipe(done);
		}),
	);
}

const ValueInput = Html.ref("RecordValueInput", "input");
const focusValue = HtmlCommand.focus(ValueInput, () => Component.noop);

const valueOf = (row: Row, field: Field): string => {
	const v = row.values[field.name];
	return v === null || v === undefined ? "" : String(v);
};

export const RecordPanelNoDeps = Html.component({
	name: "RecordPanel",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
		recordId: Schema.String,
	}),
	model: Schema.Struct({
		/** The title being typed; null until the user types. */
		title: Schema.NullOr(Schema.String),
		editing: Schema.NullOr(Schema.String),
		draft: Schema.String,
		active: Schema.Number,
		/** Below the app's 880px breakpoint: pickers are bottom sheets. */
		compact: Schema.Boolean,
		/** "Open as page" is running. */
		opening: Schema.Boolean,
	}),
	message: RecordPanelMessage,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	restore: false,
	queries: {
		contents: {
			query: DatabaseRows,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				databaseId: props.database.id,
			}),
		},
		members: {
			query: WorkspaceMembers,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
		pages: {
			query: WorkspacePages,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: () => ({
		title: null,
		editing: null,
		draft: "",
		active: 0,
		compact: false,
		opening: false,
	}),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery(COMPACT, (compact) =>
			RecordPanelMessage.ChangedCompact({ compact }),
		),
	],
	update: ($, message) => {
		const { workspaceId, recordId } = $.props;
		const contents = AsyncResult.isSuccess($.queries.contents)
			? $.queries.contents.value
			: null;
		const row = contents?.rows.find((r) => r.record.id === recordId);
		const field = contents?.fields.find((f) => f.id === $.model.editing);
		const sources = sourcesOf($.queries, contents);
		const closed = () => $.evolve({ editing: null, draft: "", active: 0 });
		const save = (value: string, options?: ReadonlyArray<string>) =>
			field === undefined
				? closed()
				: closed().run(
						SaveRecordValue.make({
							workspaceId,
							recordId,
							fieldId: field.id,
							value,
							...(options === undefined ? {} : { options }),
						}),
					);
		const items = () =>
			row === undefined || field === undefined
				? []
				: pickItems(field, row.values[field.name], $.model.draft, sources);
		const choose = (index: number) => {
			const item = items()[index];
			if (row === undefined || field === undefined || item === undefined)
				return $.model;
			const choice = pickChoice(field, row.values[field.name], item);
			return save(
				choice.value,
				choice.newOption === null
					? undefined
					: [...(field.options ?? []), choice.newOption],
			);
		};
		const commit = () =>
			row === undefined || field === undefined || PICKED.has(field.type)
				? closed()
				: $.model.draft === valueOf(row, field)
					? closed()
					: save($.model.draft);
		const saveTitle = () => {
			const title = $.model.title;
			const cleared = $.evolve({ title: null });
			return title === null || row === undefined || title === row.record.title
				? cleared
				: cleared.run(RenameRecordTitle.make({ workspaceId, recordId, title }));
		};
		return Msg.match(message, {
			Closed: () =>
				saveTitle().send(
					DatabaseProvider,
					DatabaseProviderMessage.ClosedRecord(),
				),
			ChangedTitle: ({ value }) => $.evolve({ title: value }),
			PressedTitleKey: ({ key }) => (key === "Enter" ? saveTitle() : $.model),
			BlurredTitle: () => saveTitle(),
			ClickedValue: ({ fieldId }) => {
				const f = contents?.fields.find((x) => x.id === fieldId);
				if (row === undefined || f === undefined) return $.model;
				if (f.type === "checkbox")
					return $.run(
						SaveRecordValue.make({
							workspaceId,
							recordId,
							fieldId,
							value: row.values[f.name] === true ? "false" : "true",
						}),
					);
				return $.evolve({
					editing: fieldId,
					draft: PICKED.has(f.type) ? "" : valueOf(row, f),
					active: 0,
				}).run(focusValue);
			},
			ChangedDraft: ({ value }) => $.evolve({ draft: value, active: 0 }),
			PressedKey: ({ key }) => {
				if (field !== undefined && PICKED.has(field.type))
					return key === "Enter"
						? choose($.model.active)
						: key === "Escape" || key === "Tab"
							? closed()
							: $.evolve({
									active: stepPick(key, $.model.active, items().length),
								});
				return key === "Enter"
					? commit()
					: key === "Escape"
						? closed()
						: $.model;
			},
			BlurredEditor: () => commit(),
			PickedItem: ({ index }) => choose(index),
			ClickedOpenPage: () =>
				row === undefined || $.model.opening
					? $.model
					: $.evolve({ opening: true }).run(
							goToRecordPage<typeof Msg.Type>(
								{ workspaceId, recordId, pageId: row.record.pageId },
								(route) => Msg.OpenedPage(route),
								(reason) => Msg.FailedWrite({ reason }),
							),
						),
			OpenedPage: ({ slug, pageId }) =>
				$.evolve({ opening: false })
					.run(pushPage(slug, pageId))
					.send(DatabaseProvider, DatabaseProviderMessage.ClosedRecord()),
			ChangedCompact: ({ compact }) => $.evolve({ compact }),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.evolve({ opening: false }).send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't save: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const contents = AsyncResult.isSuccess(h.queries.contents)
			? h.queries.contents.value
			: null;
		const row = contents?.rows.find((r) => r.record.id === h.props.recordId);
		const sources = sourcesOf(h.queries, contents);
		const names = namesOf(sources);
		const anchor = `--record-${h.props.recordId}`;

		const editor = (field: Field, row: Row) =>
			PICKED.has(field.type)
				? pickerView(h, {
						field,
						items: pickItems(
							field,
							row.values[field.name],
							model.draft,
							sources,
						),
						active: model.active,
						query: model.draft,
						compact: model.compact,
						anchor,
						input: ValueInput,
						onQuery: (value) => Msg.ChangedDraft({ value }),
						onKey: (key) => Msg.PressedKey({ key }),
						onPick: (index) => Msg.PickedItem({ index }),
						onClose: Msg.BlurredEditor(),
					})
				: h.input
						.ref(ValueInput)
						.attr(
							"type",
							field.type === "number"
								? "number"
								: field.type === "date"
									? "date"
									: "text",
						)
						.attr("name", `cell-${field.type}`)
						.attr("aria-label", `Edit ${field.name}`)
						.value(model.draft)
						.on("input", ({ value }) => Msg.ChangedDraft({ value }))
						.on("keydown", ({ key }) => Msg.PressedKey({ key }))
						.on("blur", Msg.BlurredEditor())
						.style(cellEditorStyle);

		const property = (field: Field, row: Row) => {
			const editing = model.editing === field.id;
			const readOnly = fieldTypeSpec(field.type).readOnly;
			return h.div
				.key(field.id)
				.class("contents")
				.children(
					h.div
						.class("text-text-3 text-[12.5px] pt-[7px]")
						.children(field.name),
					h.div
						.class("record-panel-prop-value relative min-h-[28px]")
						.style(
							editing &&
								(field.type === "select" || field.type === "multiSelect")
								? { anchorName: anchor }
								: {},
						)
						.children(
							editing
								? editor(field, row)
								: h.button
										.attr("type", "button")
										.attr("aria-label", `Edit ${field.name}`)
										.attr("disabled", readOnly ? "" : undefined)
										.class(
											"block w-full text-left bg-transparent border-none px-[7px] py-1 rounded cursor-pointer min-h-[24px] pointer-coarse:min-h-11 pointer-coarse:flex pointer-coarse:items-center pointer-coarse:bg-surface-2 text-text-2 transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text disabled:cursor-default",
										)
										.on("click", Msg.ClickedValue({ fieldId: field.id }))
										.children(
											CellDisplay(
												h,
												field,
												row.values,
												contents?.relationTitles ?? {},
												names,
											),
										),
						),
				);
		};

		const scrim = h.div.class("absolute inset-0").on("click", Msg.Closed());
		// A native modal dialog, as appUi.modal: Escape arrives as `cancel`,
		// focus is trapped and handed back. The aside is the app's.
		return h.dialog
			.class(
				"fixed inset-0 m-0 w-full h-full max-w-none max-h-none border-none p-0 text-inherit hidden open:flex justify-end bg-scrim backdrop-blur-[4px] backdrop:bg-transparent [animation:fade-in_0.14s_var(--ease)]",
			)
			.modal(true)
			.attr("aria-label", "Record details")
			.on("cancel", Msg.Closed())
			.children(
				scrim,
				h.aside
					// The dialog focuses the sheet itself, not ×. Inline: the app's
					// unlayered :focus-visible outline beats a utility.
					.attr("tabindex", "-1")
					.attr("autofocus", "")
					.style({ outline: "none" })
					.class(
						"relative w-[min(520px,90vw)] h-full bg-surface border-l border-border-mid shadow-[var(--shadow-xl)] flex flex-col px-7 pb-7 pt-[18px] overflow-y-auto [animation:slide-from-right_0.18s_var(--ease-spring)] [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm",
					)
					.children(
						h.header
							.class("flex justify-end mb-0.5")
							.children(
								h.button
									.attr("type", "button")
									.class(ui.iconButton)
									.attr("title", "Close (Esc)")
									.attr("aria-label", "Close")
									.on("click", Msg.Closed())
									.children("×"),
							),
						row === undefined
							? h.p.attr("aria-busy", "true").children("Loading…")
							: [
									h.input
										.key("title")
										.attr("name", "record-title")
										.attr("aria-label", "Record title")
										.attr("placeholder", "Untitled")
										.class(
											"[font-family:var(--font-title)] text-[24px] font-bold border-none outline-none bg-transparent w-full pt-1 pb-1.5 text-text tracking-[-0.02em] focus:border-b-2 focus:border-b-accent",
										)
										.value(model.title ?? row.record.title)
										.on("input", ({ value }) => Msg.ChangedTitle({ value }))
										.on("keydown", ({ key }) => Msg.PressedTitleKey({ key }))
										.on("blur", Msg.BlurredTitle()),
									h.button
										.key("page")
										.attr("type", "button")
										.class(`${buttonClass.ghost} mb-[18px]`)
										.attr("disabled", model.opening ? "" : undefined)
										.on("click", Msg.ClickedOpenPage())
										.children(
											row.record.pageId !== null
												? "↗ Open page"
												: model.opening
													? "Opening…"
													: "↗ Open as page",
										),
									h.section
										.key("props")
										.class(
											"grid grid-cols-[130px_1fr] gap-y-1.5 gap-x-3 items-start mb-6",
										)
										.children(
											(contents?.fields ?? []).map((f) => property(f, row)),
											contents?.fields.length === 0 &&
												h.div
													.class("col-span-2 text-text-3 text-[13px] pt-2")
													.children(
														"No properties yet. Add one from the table header.",
													),
										),
								],
					),
			);
	},
});

export const RecordPanel = RecordPanelNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			SaveRecordValue.layer,
			RenameRecordTitle.layer,
			GoToRecordPage.layer,
			WorkspaceMembers.layer,
			WorkspacePages.layer,
		),
	),
);
