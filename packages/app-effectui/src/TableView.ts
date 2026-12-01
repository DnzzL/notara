import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import {
	AGG_LABEL,
	type AggType,
	aggregate,
	supportsNumericAggregation,
} from "#aggregate";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
} from "./DatabaseProvider.ts";
import { DbApi } from "./DbApi.ts";
import { CellDisplay } from "./dbCells.ts";
import {
	DatabaseSummary,
	type Field,
	fieldWidth,
	RecordsTag,
	type Row,
	visibleRows,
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
import { AddProperty, ColumnHeader, TitleHeader } from "./dbFields.ts";
import { DatabaseRows } from "./dbQueries.ts";
import { COMPACT, strip } from "./dbStrip.ts";
import { cellEditorStyle, ui } from "./dbUi.ts";
import { WorkspacePages } from "./queries.ts";
import { GoToRecordPage, goToRecordPage, pushPage } from "./RecordPanel.ts";
import { WorkspaceMembers } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

/** The title column's id in `editing`. */
export const TITLE = "__title__";

/** Field types edited in place with a text input. */
const TYPED = new Set(["text", "number", "date"]);
/** packages/app's MobileRuler glyphs (not the registry's: the strip has its own). */
const RULER_GLYPH: Readonly<Record<string, string>> = {
	text: "Aa",
	number: "#",
	select: "◉",
	multiSelect: "◈",
	date: "▤",
	checkbox: "☑",
	relation: "⇄",
	page: "▸",
	formula: "ƒ",
	people: "☺",
};
const rulerGlyph = (type: string) => RULER_GLYPH[type] ?? "•";
/** The other types a tap can change here (a list, a toggle). */
const EDITABLE = new Set([...PICKED, "checkbox"]);

const CellInput = Html.ref("CellInput", "input");
// Focus is all the editor needs; whether the ref was found changes nothing.
const silent = () => Component.noop;
const focusInput = HtmlCommand.focus(CellInput, silent);

const Editing = Schema.Struct({
	recordId: Schema.String,
	fieldId: Schema.String,
});

export const TableMessage = UiSchema.TaggedEnum({
	ClickedCell: { recordId: Schema.String, fieldId: Schema.String },
	UpdatedDraft: { value: Schema.String },
	PressedCellKey: { key: Schema.String },
	BlurredCell: {},
	PickedItem: { index: Schema.Number },
	ClickedOpenRecord: { recordId: Schema.String },
	/** Cmd/Ctrl-click on a page chip in `recordId`'s row. */
	ClickedPageChip: { recordId: Schema.String, pageId: Schema.String },
	ToggledRow: { recordId: Schema.String },
	OpenedPage: { slug: Schema.String, pageId: Schema.String },
	ClickedNewRecord: {},
	CreatedRecord: { recordId: Schema.String },
	ChangedCalculation: { fieldId: Schema.String, agg: Schema.String },
	ChangedCompact: { compact: Schema.Boolean },
	SelectedField: { index: Schema.Number },
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});

const done = Effect.match({
	onSuccess: () => TableMessage.SucceededWrite(),
	onFailure: (e: { readonly message: string }) =>
		TableMessage.FailedWrite({ reason: e.message }),
});

export class SaveCell extends Command.Service<SaveCell>()("notara/SaveCell", {
	args: {
		workspaceId: Schema.String,
		recordId: Schema.String,
		fieldId: Schema.String,
		value: Schema.String,
		/** The field's options with a new one, written first ("Create …"). */
		options: Schema.optional(Schema.Array(Schema.String)),
	},
	success: TableMessage,
	invalidates: () => [RecordsTag],
}) {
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

export class RenameRecord extends Command.Service<RenameRecord>()(
	"notara/RenameRecord",
	{
		args: {
			workspaceId: Schema.String,
			recordId: Schema.String,
			title: Schema.String,
		},
		success: TableMessage,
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

export class AddRecord extends Command.Service<AddRecord>()(
	"notara/AddRecord",
	{
		args: { workspaceId: Schema.String, databaseId: Schema.String },
		success: TableMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId }) =>
				api.createRecord(workspaceId, databaseId, null).pipe(
					Effect.match({
						onSuccess: (recordId) => TableMessage.CreatedRecord({ recordId }),
						onFailure: (e) => TableMessage.FailedWrite({ reason: e.message }),
					}),
				);
		}),
	);
}

/** The stored string a typed edit starts from. */
const draftOf = (row: Row, field: Field | null): string => {
	if (field === null) return row.record.title;
	const v = row.values[field.name];
	return v === null || v === undefined ? "" : String(v);
};

const AGGS_TEXT: ReadonlyArray<AggType> = ["none", "count", "filled", "empty"];
const AGGS_NUMBER: ReadonlyArray<AggType> = [
	...AGGS_TEXT,
	"sum",
	"avg",
	"min",
	"max",
];
const AGG_OPTION: Readonly<Record<AggType, string>> = {
	...AGG_LABEL,
	count: "Count all",
	filled: "Count values",
	empty: "Count empty",
};

export const TableViewNoDeps = Html.component({
	name: "TableView",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Struct({
		editing: Schema.NullOr(Editing),
		draft: Schema.String,
		/** Footer calculation per column (field id, or TITLE). */
		calculations: Schema.Record(Schema.String, Schema.String),
		/** Below packages/app's 880px breakpoint: the field ruler. */
		compact: Schema.Boolean,
		/** The field the ruler shows. */
		fieldIndex: Schema.Number,
		/** A list editor's cursor (its query is `draft`). */
		active: Schema.Number,
		/** Rows ticked in the gutter. */
		selected: Schema.Array(Schema.String),
	}),
	message: TableMessage,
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
		// What the people and page editors pick from.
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
		editing: null,
		draft: "",
		calculations: {},
		compact: false,
		fieldIndex: 0,
		active: 0,
		selected: [],
	}),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery(COMPACT, (compact) =>
			TableMessage.ChangedCompact({ compact }),
		),
	],
	update: ($, message) => {
		const { workspaceId, database } = $.props;
		const contents = AsyncResult.isSuccess($.queries.contents)
			? $.queries.contents.value
			: null;
		const fieldOf = (id: string) =>
			contents?.fields.find((f) => f.id === id) ?? null;
		const sources = sourcesOf($.queries, contents);
		const closed = () => $.evolve({ editing: null, draft: "", active: 0 });
		/** The open list editor: its field, the row's value and its rows. */
		const picker = () => {
			const editing = $.model.editing;
			const field = editing === null ? null : fieldOf(editing.fieldId);
			const row = contents?.rows.find((r) => r.record.id === editing?.recordId);
			if (editing === null || field === null || row === undefined) return null;
			const value = row.values[field.name];
			return {
				field,
				recordId: row.record.id,
				value,
				items: pickItems(field, value, $.model.draft, sources),
			};
		};
		const choose = (index: number) => {
			const p = picker();
			const item = p?.items[index];
			if (p === null || item === undefined) return $.model;
			const choice = pickChoice(p.field, p.value, item);
			return closed().run(
				SaveCell.make({
					workspaceId,
					recordId: p.recordId,
					fieldId: p.field.id,
					value: choice.value,
					...(choice.newOption === null
						? {}
						: { options: [...(p.field.options ?? []), choice.newOption] }),
				}),
			);
		};
		const commit = () => {
			const editing = $.model.editing;
			if (editing === null || contents === null) return $.model;
			const row = contents.rows.find((r) => r.record.id === editing.recordId);
			const closed = $.evolve({ editing: null, draft: "" });
			if (row === undefined) return closed;
			if (editing.fieldId === TITLE)
				return $.model.draft === row.record.title
					? closed
					: closed.run(
							RenameRecord.make({
								workspaceId,
								recordId: row.record.id,
								title: $.model.draft,
							}),
						);
			const field = fieldOf(editing.fieldId);
			if (field === null || $.model.draft === draftOf(row, field))
				return closed;
			return closed.run(
				SaveCell.make({
					workspaceId,
					recordId: row.record.id,
					fieldId: field.id,
					value: $.model.draft,
				}),
			);
		};
		return TableMessage.match(message, {
			ClickedCell: ({ recordId, fieldId }) => {
				const row = contents?.rows.find((r) => r.record.id === recordId);
				if (row === undefined) return $.model;
				if (fieldId === TITLE)
					return $.evolve({
						editing: { recordId, fieldId },
						draft: row.record.title,
					}).run(focusInput);
				const field = fieldOf(fieldId);
				if (field === null) return $.model;
				if (field.type === "checkbox")
					return $.run(
						SaveCell.make({
							workspaceId,
							recordId,
							fieldId,
							value: row.values[field.name] === true ? "false" : "true",
						}),
					);
				if (PICKED.has(field.type))
					return $.evolve({
						editing: { recordId, fieldId },
						draft: "",
						active: 0,
					}).run(focusInput);
				return TYPED.has(field.type)
					? $.evolve({
							editing: { recordId, fieldId },
							draft: draftOf(row, field),
						}).run(focusInput)
					: $.model;
			},
			UpdatedDraft: ({ value }) => $.evolve({ draft: value, active: 0 }),
			PressedCellKey: ({ key }) => {
				const p = picker();
				if (p !== null && PICKED.has(p.field.type))
					return key === "Enter"
						? choose($.model.active)
						: key === "Escape" || key === "Tab"
							? closed()
							: $.evolve({
									active: stepPick(key, $.model.active, p.items.length),
								});
				return key === "Enter"
					? commit()
					: key === "Escape"
						? closed()
						: $.model;
			},
			BlurredCell: () => {
				const p = picker();
				return p !== null && PICKED.has(p.field.type) ? closed() : commit();
			},
			PickedItem: ({ index }) => choose(index),
			// A record with a page opens the page, as the app's handleOpenRecord.
			ClickedOpenRecord: ({ recordId }) => {
				const pageId = AsyncResult.isSuccess($.queries.contents)
					? ($.queries.contents.value.rows.find((r) => r.record.id === recordId)
							?.record.pageId ?? null)
					: null;
				return pageId === null
					? $.send(
							DatabaseProvider,
							DatabaseProviderMessage.OpenedRecord({ recordId }),
						)
					: $.run(
							goToRecordPage<typeof TableMessage.Type>(
								{ workspaceId, recordId, pageId },
								(route) => TableMessage.OpenedPage(route),
								(reason) => TableMessage.FailedWrite({ reason }),
							),
						);
			},
			// The page is known, so GoToRecordPage only answers its route.
			ClickedPageChip: ({ recordId, pageId }) =>
				$.run(
					goToRecordPage<typeof TableMessage.Type>(
						{ workspaceId, recordId, pageId },
						(route) => TableMessage.OpenedPage(route),
						(reason) => TableMessage.FailedWrite({ reason }),
					),
				),
			ToggledRow: ({ recordId }) =>
				$.evolve({
					selected: (s) =>
						s.includes(recordId)
							? s.filter((id) => id !== recordId)
							: [...s, recordId],
				}),
			OpenedPage: ({ slug, pageId }) => $.run(pushPage(slug, pageId)),
			CreatedRecord: ({ recordId }) =>
				$.send(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId }),
				),
			ClickedNewRecord: () =>
				$.run(AddRecord.make({ workspaceId, databaseId: database.id })),
			ChangedCalculation: ({ fieldId, agg }) =>
				$.evolve({
					calculations: (c) => ({ ...c, [fieldId]: agg }),
				}),
			ChangedCompact: ({ compact }) => $.evolve({ compact }),
			SelectedField: ({ index }) => $.evolve({ fieldIndex: index }),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't save: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const { database } = h.props;
		if (!AsyncResult.isSuccess(h.queries.contents))
			return h.p.attr("aria-busy", "true").children("Loading…");
		const contents = h.queries.contents.value;
		const { fields, relationTitles } = contents;
		const { filters, sorts, viewType } = h.reads.provider;
		const rows = visibleRows(contents, filters, sorts);
		const showTitle = !database.titleHidden;
		const isEditing = (recordId: string, fieldId: string) =>
			model.editing?.recordId === recordId && model.editing.fieldId === fieldId;

		const Input = (title: boolean, type: string) => {
			const input = h.input
				.ref(CellInput)
				.attr(
					"type",
					type === "number" ? "number" : type === "date" ? "date" : "text",
				)
				.attr("aria-label", "Edit cell")
				.value(model.draft)
				.on("input", ({ value }) => TableMessage.UpdatedDraft({ value }))
				.on("keydown", ({ key }) => TableMessage.PressedCellKey({ key }))
				.on("blur", TableMessage.BlurredCell());
			return title ? input.class(ui.titleInput) : input.style(cellEditorStyle);
		};

		const sources = sourcesOf(h.queries, contents);
		/** Member and page names, for people and page cells. */
		const names = namesOf(sources);
		const anchor = `--cell-${database.id}`;
		const Picker = (field: Field, row: Row) =>
			pickerView(h, {
				field,
				items: pickItems(field, row.values[field.name], model.draft, sources),
				active: model.active,
				query: model.draft,
				compact: model.compact,
				anchor,
				input: CellInput,
				onQuery: (value) => TableMessage.UpdatedDraft({ value }),
				onKey: (key) => TableMessage.PressedCellKey({ key }),
				onPick: (index) => TableMessage.PickedItem({ index }),
				onClose: TableMessage.BlurredCell(),
			});
		/** Select pickers hang under their cell; the others under their box. */
		const anchored = (field: Field, editing: boolean) =>
			editing && (field.type === "select" || field.type === "multiSelect")
				? { anchorName: anchor }
				: {};

		const cell = (row: Row, field: Field) => {
			const editing = isEditing(row.record.id, field.id);
			return h.td
				.key(field.id)
				.class(ui.cellTd)
				.attr("data-field-type", field.type)
				.style(anchored(field, editing))
				.children(
					editing && PICKED.has(field.type)
						? Picker(field, row)
						: editing
							? Input(false, field.type)
							: h.div
									.class(ui.cell)
									.on(
										"click",
										TableMessage.ClickedCell({
											recordId: row.record.id,
											fieldId: field.id,
										}),
									)
									.children(
										CellDisplay(
											h,
											field,
											row.values,
											relationTitles,
											names,
											(pageId, modifier) =>
												modifier
													? TableMessage.ClickedPageChip({
															recordId: row.record.id,
															pageId,
														})
													: TableMessage.ClickedCell({
															recordId: row.record.id,
															fieldId: field.id,
														}),
										),
									),
				);
		};

		const calc = (key: string, field: Field | null) => {
			const type = field?.type ?? "text";
			const agg = (model.calculations[key] ?? "none") as AggType;
			const result =
				field === null
					? aggregate(rows, { name: "", type: "text" }, agg, true)
					: aggregate(rows, field, agg);
			const label =
				result === null
					? AGG_LABEL.none
					: `${AGG_LABEL[agg]} ${Number.isInteger(result) ? result : result.toFixed(2)}`;
			return h.td
				.key(key)
				.class(
					field === null
						? "px-2 py-1.5 align-middle"
						: "px-2 py-[3px] align-middle",
				)
				.style({ borderTop: "1px solid var(--border)" })
				.children(
					h.div
						.style({
							position: "relative",
							display: "flex",
							alignItems: "center",
							justifyContent: "flex-end",
							gap: "4px",
						})
						.children(
							h.span
								.style({
									fontSize: "12px",
									color: result === null ? "var(--text-3)" : "var(--text)",
								})
								.children(label),
							h.select
								.attr("name", "column-summary")
								.attr("title", "Summary")
								.attr("aria-label", `Summary of ${field?.name ?? "title"}`)
								.style({
									position: "absolute",
									inset: "0",
									width: "100%",
									height: "100%",
									opacity: "0",
									cursor: "pointer",
									border: "none",
								})
								.value(agg)
								.on("change", ({ value }) =>
									TableMessage.ChangedCalculation({ fieldId: key, agg: value }),
								)
								.children(
									(supportsNumericAggregation(type)
										? AGGS_NUMBER
										: AGGS_TEXT
									).map((a) =>
										h.option.key(a).attr("value", a).children(AGG_OPTION[a]),
									),
								),
						),
				);
		};

		const columns = fields.length + (showTitle ? 3 : 2);
		const end = {
			position: "sticky",
			right: "0",
			background: "var(--bg)",
			zIndex: "2",
		} as const;

		const statusline = h.div
			.class("db-statusline")
			.children(
				h.span.children(
					h.i.class("lbl").children("records"),
					h.b.children(String(rows.length)),
					rows.length !== contents.rows.length &&
						h.span
							.style({ padding: "0", border: "none" })
							.children(`of ${contents.rows.length}`),
				),
				h.span.children(
					h.i.class("lbl").children("fields"),
					h.b.children(String(fields.length)),
				),
				filters.length > 0 &&
					h.span.children(
						h.i.class("lbl").children("filters"),
						h.b.children(String(filters.length)),
					),
				sorts[0] !== undefined &&
					h.span.children(
						h.i.class("lbl").children("sort"),
						h.b.children(
							`${fields.find((f) => f.id === sorts[0]?.fieldId)?.name ?? "—"} ${sorts[0].direction === "desc" ? "↓" : "↑"}`,
						),
						sorts.length > 1 && `+${sorts.length - 1}`,
					),
				h.span.children(viewType),
			);

		if (model.compact) return h.div.children(ruler(), statusline);

		return h.div.children(
			h.div
				.style({
					overflowX: "auto",
					overflowY: "auto",
					maxHeight: "calc(100vh - 200px)",
				})
				.children(
					h.table.class(ui.table).children(
						h.thead.children(
							h.tr.children(
								h.th.class(ui.gutterTh),
								showTitle &&
									TitleHeader(h, {
										key: TITLE,
										props: { workspaceId: h.props.workspaceId, database },
									}),
								...fields.map((field) =>
									ColumnHeader(h, {
										key: field.id,
										props: {
											workspaceId: h.props.workspaceId,
											database,
											field,
											order: fields.map((f) => f.id),
										},
									}),
								),
								AddProperty(h, {
									key: "add",
									props: { workspaceId: h.props.workspaceId, database },
								}),
							),
						),
						h.tbody.children(
							rows.length === 0 &&
								h.tr.key("empty").children(
									h.td
										.attr("colspan", String(columns))
										.class(ui.emptyTd)
										.children(
											fields.length === 0
												? "Empty database — add a property from the column ‘+’, or just press New below."
												: "No records yet. Press New below to create one.",
										),
								),
							...rows.map((row) => {
								const selected = model.selected.includes(row.record.id);
								return h.tr
									.key(row.record.id)
									.class(`${ui.row} group/row`)
									.style(selected ? { background: "var(--accent-dim)" } : {})
									.children(
										h.td.class(ui.gutterTd).children(
											// The grip only keeps the look: rows don't drag here.
											h.div.class("flex items-center gap-0.5").children(
												h.input
													.attr("type", "checkbox")
													.attr("name", "row-select")
													.attr("title", "Select row")
													.attr(
														"aria-label",
														`Select ${row.record.title || "Untitled"}`,
													)
													.class(
														selected
															? "cursor-pointer"
															: "cursor-pointer opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100",
													)
													.style({ marginRight: "2px" })
													.checked(selected)
													.on(
														"change",
														TableMessage.ToggledRow({
															recordId: row.record.id,
														}),
													),
												h.div
													.class(ui.grip)
													.attr("aria-hidden", "true")
													.children("⋮⋮"),
												h.button
													.attr("type", "button")
													.class(
														row.record.pageId === null
															? `${ui.openRecord} opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100`
															: ui.openRecord,
													)
													.attr(
														"title",
														row.record.pageId === null
															? "Open record"
															: "Open page",
													)
													.attr(
														"aria-label",
														`Open ${row.record.title || "Untitled"}`,
													)
													.on(
														"click",
														TableMessage.ClickedOpenRecord({
															recordId: row.record.id,
														}),
													)
													.children(row.record.pageId === null ? "↗" : "📄"),
											),
										),
										showTitle &&
											h.td
												.key(TITLE)
												.class(ui.titleTd)
												.style({
													minWidth: "180px",
													width: `${fieldWidth("text")}px`,
												})
												.children(
													isEditing(row.record.id, TITLE)
														? Input(true, "text")
														: h.div
																.class(ui.titleCell)
																.on(
																	"click",
																	TableMessage.ClickedCell({
																		recordId: row.record.id,
																		fieldId: TITLE,
																	}),
																)
																.children(row.record.title),
												),
										...fields.map((f) => cell(row, f)),
										h.td.style(end),
									);
							}),
							h.tr
								.key("new")
								.children(
									h.td
										.attr("colspan", String(columns))
										.children(
											h.button
												.attr("type", "button")
												.class(ui.newRecord)
												.on("click", TableMessage.ClickedNewRecord())
												.children(
													h.span
														.class("min-w-0 truncate")
														.children("+ New record"),
												),
										),
								),
						),
						h.tfoot.children(
							h.tr.children(
								h.td.style({ borderTop: "1px solid var(--border)" }),
								showTitle && calc(TITLE, null),
								...fields.map((f) => calc(f.id, f)),
								h.td.style({ borderTop: "1px solid var(--border)", ...end }),
							),
						),
					),
				),
			statusline,
		);

		/**
		 * packages/app's MobileRuler: the record list stays put, the strip picks
		 * the one field it shows. A tap edits in a bottom sheet.
		 */
		function ruler() {
			if (fields.length === 0)
				return h.div
					.class("db-ruler-empty")
					.children("Empty database — add a property to get started.");
			const index = Math.min(model.fieldIndex, fields.length - 1);
			const field = fields[index] as Field;
			const panelId = `ruler-${database.id}`;
			const agg = (model.calculations[field.id] ?? "none") as AggType;
			const result = aggregate(rows, field, agg);
			const editable = TYPED.has(field.type) || EDITABLE.has(field.type);
			const editRow =
				model.editing === null
					? undefined
					: rows.find((r) => r.record.id === model.editing?.recordId);
			const editField =
				model.editing?.fieldId === TITLE
					? null
					: fields.find((f) => f.id === model.editing?.fieldId);
			return h.div.class("db-ruler").children(
				strip(h, {
					label: "Field",
					panelId,
					index,
					items: fields.map((f) => ({
						key: f.id,
						label: [h.span.class("g").children(rulerGlyph(f.type)), f.name],
					})),
					select: (index) => TableMessage.SelectedField({ index }),
				}),
				h.div
					.class("db-strip-caption")
					.children(
						h.span.children(`field ${index + 1}/${fields.length}`),
						h.span.children("·"),
						h.span.children(field.type),
						h.span
							.class("right")
							.children(
								`${rows.length} ${rows.length === 1 ? "record" : "records"}`,
							),
						h.button
							.attr("type", "button")
							.class("db-strip-new")
							.on("click", TableMessage.ClickedNewRecord())
							.children("+ New"),
					),
				h.div.attr("id", panelId).children(
					rows.length === 0 &&
						h.div
							.class("db-ruler-empty")
							.children("No records yet. Press New below to create one."),
					rows.map((row) =>
						h.div
							.key(row.record.id)
							.class("db-ruler-row")
							.children(
								h.button
									.attr("type", "button")
									.class("n")
									.on(
										"click",
										TableMessage.ClickedOpenRecord({ recordId: row.record.id }),
									)
									.children(row.record.title || "Untitled"),
								h.button
									.attr("type", "button")
									.class("v")
									.attr("disabled", editable ? undefined : "")
									.on(
										"click",
										TableMessage.ClickedCell({
											recordId: row.record.id,
											fieldId: field.id,
										}),
									)
									.children(
										CellDisplay(h, field, row.values, relationTitles, names),
									),
							),
					),
				),
				h.div.class("db-ruler-footer").children(
					result === null
						? h.span.class("calc").children("Calculate")
						: h.span.class("result").children(
								h.span.class("label").children(AGG_LABEL[agg]),
								result.toLocaleString(undefined, {
									maximumFractionDigits: 2,
								}),
							),
					h.select
						.attr("name", "mobile-column-summary")
						.attr("title", "Summary")
						.attr("aria-label", `Summary for ${field.name}`)
						.value(agg)
						.on("change", ({ value }) =>
							TableMessage.ChangedCalculation({
								fieldId: field.id,
								agg: value,
							}),
						)
						.children(
							(supportsNumericAggregation(field.type)
								? AGGS_NUMBER
								: AGGS_TEXT
							).map((a) =>
								h.option.key(a).attr("value", a).children(AGG_OPTION[a]),
							),
						),
				),
				editRow !== undefined &&
					editField !== undefined && [
						// Closing blurs the editor first, which commits, as on desktop.
						h.button
							.key("scrim")
							.attr("type", "button")
							.class("db-sheet-scrim")
							.attr("aria-label", "Close editor")
							.on("click", TableMessage.PressedCellKey({ key: "Escape" })),
						h.div
							.key("sheet")
							.class("db-sheet")
							.attr("role", "dialog")
							.attr(
								"aria-label",
								`Edit ${editField?.name ?? (database.titleLabel || "Name")}`,
							)
							.children(
								h.div.class("db-sheet-grab"),
								h.div
									.class("db-sheet-head")
									.children(
										h.span
											.class("f")
											.children(
												h.span
													.class("db-type-glyph")
													.children(rulerGlyph(editField?.type ?? "text")),
												" ",
												editField?.name ?? (database.titleLabel || "Name"),
											),
										h.span
											.class("r")
											.children(editRow.record.title || "Untitled"),
									),
								h.div
									.class("db-cell db-sheet-slot")
									.children(
										editField !== null && PICKED.has(editField.type)
											? Picker(editField, editRow)
											: Input(false, editField?.type ?? "text"),
									),
							),
					],
			);
		}
	},
});

export const TableView = TableViewNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			SaveCell.layer,
			RenameRecord.layer,
			AddRecord.layer,
			GoToRecordPage.layer,
			WorkspaceMembers.layer,
			WorkspacePages.layer,
		),
	),
);
