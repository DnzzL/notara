import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { buttonClass } from "#button-styles";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
} from "./DatabaseProvider.ts";
import { DbApi } from "./DbApi.ts";
import {
	buildAgenda,
	DAYS,
	dayKey,
	dayOf,
	formatAgendaDay,
	MONTHS,
	monthCells,
} from "./dbCalendar.ts";
import { CellDisplay } from "./dbCells.ts";
import {
	DatabaseSummary,
	type Field,
	RecordsTag,
	type Row,
	ViewType,
	visibleRows,
} from "./dbDomain.ts";
import { namesOf, sourcesOf } from "./dbEditors.ts";
import { DatabaseRows } from "./dbQueries.ts";
import { COMPACT, strip } from "./dbStrip.ts";
import { ui } from "./dbUi.ts";
import { viewTypeTabs } from "./dbViewTypes.ts";
import { WorkspacePages } from "./queries.ts";
import { GoToRecordPage, goToRecordPage, pushPage } from "./RecordPanel.ts";
import { WorkspaceMembers } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import { ViewSwitcher } from "./ViewSwitcher.ts";

export const CalendarMessage = UiSchema.TaggedEnum({
	ClickedViewType: { viewType: ViewType },
	PickedDateField: { fieldId: Schema.String },
	ClickedPrev: {},
	ClickedNext: {},
	ClickedAddDay: { day: Schema.String },
	ChangedTitle: { value: Schema.String },
	CancelledAdd: {},
	SubmittedAdd: {},
	ClickedNew: {},
	ChangedCompact: { compact: Schema.Boolean },
	ClickedOpenRecord: { recordId: Schema.String },
	OpenedPage: { slug: Schema.String, pageId: Schema.String },
	CreatedRecord: { recordId: Schema.String },
	FailedWrite: { reason: Schema.String },
});
const Msg = CalendarMessage;

/**
 * A new record, titled, with its date when it is added to a day. packages/app
 * creates it, then sets the date; the title goes in last.
 */
export class AddDayRecord extends Command.Service<AddDayRecord>()(
	"notara/AddDayRecord",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			initial: Schema.NullOr(
				Schema.Struct({ fieldId: Schema.String, value: Schema.String }),
			),
			title: Schema.String,
		},
		success: CalendarMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, initial, title }) =>
				api.createRecord(workspaceId, databaseId, initial).pipe(
					Effect.tap((recordId) =>
						title === ""
							? Effect.void
							: api.renameRecord(workspaceId, recordId, title),
					),
					Effect.match({
						onSuccess: (recordId) => Msg.CreatedRecord({ recordId }),
						onFailure: (e) => Msg.FailedWrite({ reason: e.message }),
					}),
				);
		}),
	);
}

/** The chosen date field, else the first one. */
const dateFieldOf = (
	fields: ReadonlyArray<Field>,
	id: string | null,
): Field | null =>
	fields.find((f) => f.id === id && f.type === "date") ??
	fields.find((f) => f.type === "date") ??
	null;

export const CalendarViewNoDeps = Html.component({
	name: "CalendarView",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Struct({
		year: Schema.Number,
		/** 0-based. */
		month: Schema.Number,
		dateFieldId: Schema.NullOr(Schema.String),
		/** The day (`YYYY-MM-DD`) the "New record" dialog adds to. */
		addDay: Schema.NullOr(Schema.String),
		title: Schema.String,
		/** Below packages/app's 880px breakpoint: an agenda, not a grid. */
		compact: Schema.Boolean,
	}),
	message: CalendarMessage,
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
	init: () => {
		const now = new Date();
		return {
			year: now.getFullYear(),
			month: now.getMonth(),
			dateFieldId: null,
			addDay: null,
			title: "",
			compact: false,
		};
	},
	subscriptions: () => [
		HtmlSubscription.onMediaQuery(COMPACT, (compact) =>
			Msg.ChangedCompact({ compact }),
		),
	],
	update: ($, message) => {
		const { workspaceId, database } = $.props;
		const contents = AsyncResult.isSuccess($.queries.contents)
			? $.queries.contents.value
			: null;
		const dateField = dateFieldOf(contents?.fields ?? [], $.model.dateFieldId);
		const closed = { addDay: null, title: "" };
		return Msg.match(message, {
			ClickedViewType: ({ viewType }) =>
				$.send(
					DatabaseProvider,
					DatabaseProviderMessage.PickedViewType({ viewType }),
				),
			PickedDateField: ({ fieldId }) => $.evolve({ dateFieldId: fieldId }),
			ClickedPrev: () =>
				$.model.month === 0
					? $.evolve({ year: $.model.year - 1, month: 11 })
					: $.evolve({ month: $.model.month - 1 }),
			ClickedNext: () =>
				$.model.month === 11
					? $.evolve({ year: $.model.year + 1, month: 0 })
					: $.evolve({ month: $.model.month + 1 }),
			ClickedAddDay: ({ day }) => $.evolve({ addDay: day, title: "" }),
			ChangedTitle: ({ value }) => $.evolve({ title: value }),
			CancelledAdd: () => $.evolve(closed),
			SubmittedAdd: () => {
				const title = $.model.title.trim();
				const day = $.model.addDay;
				return title === "" || day === null
					? $.model
					: $.evolve(closed).run(
							AddDayRecord.make({
								workspaceId,
								databaseId: database.id,
								initial:
									dateField === null
										? null
										: { fieldId: dateField.id, value: day },
								title,
							}),
						);
			},
			// The agenda's "+ New": an untitled, undated record, opened.
			ClickedNew: () =>
				$.run(
					AddDayRecord.make({
						workspaceId,
						databaseId: database.id,
						initial: null,
						title: "",
					}),
				),
			ChangedCompact: ({ compact }) => $.evolve({ compact }),
			// A record with a page opens the page, as the app's handleOpenRecord.
			ClickedOpenRecord: ({ recordId }) => {
				const pageId =
					contents?.rows.find((r) => r.record.id === recordId)?.record.pageId ??
					null;
				return pageId === null
					? $.send(
							DatabaseProvider,
							DatabaseProviderMessage.OpenedRecord({ recordId }),
						)
					: $.run(
							goToRecordPage<typeof CalendarMessage.Type>(
								{ workspaceId, recordId, pageId },
								(route) => Msg.OpenedPage(route),
								(reason) => Msg.FailedWrite({ reason }),
							),
						);
			},
			OpenedPage: ({ slug, pageId }) => $.run(pushPage(slug, pageId)),
			CreatedRecord: ({ recordId }) =>
				$.model.compact
					? $.send(
							DatabaseProvider,
							DatabaseProviderMessage.OpenedRecord({ recordId }),
						)
					: $.model,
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
		const loaded = AsyncResult.isSuccess(h.queries.contents)
			? h.queries.contents.value
			: null;
		if (loaded === null)
			return h.p.attr("aria-busy", "true").children("Loading…");
		const fields = loaded.fields;
		const { filters, sorts } = h.reads.provider;
		const rows = visibleRows(loaded, filters, sorts);
		const dateFields = fields.filter((f) => f.type === "date");
		const dateField = dateFieldOf(fields, model.dateFieldId);
		const today = dayKey(new Date());

		const toolbar = h.div.class(ui.toolbar).children(
			h.div.class(ui.toolbarControls).children(
				ViewSwitcher(h, { props: h.props }),
				viewTypeTabs(h, "calendar", (viewType) =>
					Msg.ClickedViewType({ viewType }),
				),
				dateFields.length > 0 &&
					h.div
						.style({
							marginLeft: "16px",
							display: "flex",
							alignItems: "center",
							gap: "6px",
							fontSize: "13px",
							color: "var(--text-2)",
						})
						.children(
							h.span.style({ fontWeight: "500" }).children("Date field:"),
							h.select
								.attr("name", "calendar-date-field")
								.attr("aria-label", "Date field")
								.class(ui.groupBySelect)
								.value(dateField?.id ?? "")
								.on("change", ({ value }) =>
									Msg.PickedDateField({ fieldId: value }),
								)
								.children(
									dateFields.map((f) =>
										h.option.key(f.id).attr("value", f.id).children(f.name),
									),
								),
						),
			),
			h.span.class("db-toolbar-name").children(database.name || "Untitled"),
		);

		if (dateField === null)
			return h.div
				.class("w-full")
				.children(
					toolbar,
					h.div
						.class(ui.calendarEmpty)
						.children("Add a Date field to use the calendar view."),
				);

		const names = namesOf(sourcesOf(h.queries, loaded));
		const body = model.compact
			? agenda(h, {
					rows,
					dateFields,
					dateField,
					panelId: `calendar-${database.id}`,
					shown: fields
						.filter((f) => f.type !== "date" && f.id !== dateField.id)
						.slice(0, 1),
					relationTitles: loaded.relationTitles,
					names,
					today,
				})
			: grid(h, { model, rows, dateField, today });

		return h.div.class("w-full").children(
			toolbar,
			// The app marks it `hidden` on the agenda, but the `flex` class wins
			// and the stepper shows: kept for parity (NOT ticket).
			h.div
				.class(ui.calendarNav)
				.attr("hidden", model.compact ? "" : undefined)
				.children(
					h.button
						.attr("type", "button")
						.class(
							buttonClass({ variant: "secondary", size: "sm", icon: true }),
						)
						.attr("aria-label", "Previous month")
						.on("click", Msg.ClickedPrev())
						.children("‹"),
					h.span
						.class(ui.calendarMonth)
						.children(`${MONTHS[model.month]} ${model.year}`),
					h.button
						.attr("type", "button")
						.class(
							buttonClass({ variant: "secondary", size: "sm", icon: true }),
						)
						.attr("aria-label", "Next month")
						.on("click", Msg.ClickedNext())
						.children("›"),
				),
			body,
			model.addDay !== null && addDialog(h, model),
		);
	},
});

type H = Html.H<typeof CalendarMessage.Type>;

/**
 * The "New record" dialog, as appUi.modal but without its Toaster: the
 * dialog closes on submit, so a failed write toasts on the page. Like
 * RecordPanel, which keeps DatabaseView free of the ToastProvider.
 */
const addDialog = (
	h: H,
	model: { readonly addDay: string | null; readonly title: string },
) =>
	h.dialog
		.class(
			"fixed inset-0 m-0 w-full h-full max-w-none max-h-none border-none text-inherit hidden open:flex items-center justify-center p-6 bg-scrim backdrop-blur-[6px] backdrop:bg-transparent [animation:fade-in_0.15s_var(--ease)]",
		)
		.modal(true)
		.attr("aria-label", "New record")
		.on("cancel", Msg.CancelledAdd())
		.children(
			h.div
				.class("absolute inset-0")
				.attr("data-part", "scrim")
				.on("click", Msg.CancelledAdd()),
			h.div
				.class(
					"relative bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] w-[380px] max-w-full overflow-hidden [animation:modal-pop_0.18s_var(--ease-spring)]",
				)
				.children(
					h.div
						.class(
							"flex items-center justify-between px-5 py-4 border-b border-border",
						)
						.children(
							h.h2
								.class("text-[15px] font-semibold text-text")
								.children(`New record — ${model.addDay ?? ""}`),
							h.button
								.class(
									"bg-transparent border-none text-[17px] cursor-pointer text-text-3 p-1.5 rounded transition-[all] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
								)
								.attr("type", "button")
								.attr("aria-label", "Close")
								.on("click", Msg.CancelledAdd())
								.children("✕"),
						),
					h.div.class("p-5 flex flex-col gap-4").children(
						h.input
							.class(ui.calendarInput)
							.attr("name", "new-record-title")
							.attr("type", "text")
							.attr("placeholder", "Record title")
							.attr("aria-label", "Record title")
							.value(model.title)
							.on("input", ({ value }) => Msg.ChangedTitle({ value }))
							.on("keydown", ({ key }) =>
								key === "Enter" ? Msg.SubmittedAdd() : undefined,
							),
						h.div.class("flex justify-end gap-2").children(
							h.button
								.attr("type", "button")
								.class(buttonClass({ variant: "secondary" }))
								.on("click", Msg.CancelledAdd())
								.children("Cancel"),
							h.button
								.attr("type", "button")
								.class(buttonClass({ variant: "primary" }))
								.attr("disabled", model.title.trim() === "" ? "" : undefined)
								.on("click", Msg.SubmittedAdd())
								.children("Create"),
						),
					),
				),
		);

/** Desktop: the month grid, six weeks, records as chips on their day. */
const grid = (
	h: H,
	{
		model,
		rows,
		dateField,
		today,
	}: {
		model: { readonly year: number; readonly month: number };
		rows: ReadonlyArray<Row>;
		dateField: Field;
		today: string;
	},
) => {
	const byDay = new Map<string, Row[]>();
	for (const row of rows) {
		const day = dayOf(row, dateField.name);
		if (day !== "") byDay.set(day, [...(byDay.get(day) ?? []), row]);
	}
	return [
		h.div
			.class("grid grid-cols-7 mb-1")
			.children(
				DAYS.map((d) => h.div.key(d).class(ui.calendarDayName).children(d)),
			),
		h.div.class(ui.calendarGrid).children(
			monthCells(model.year, model.month).map((day) => {
				const key = dayKey(day);
				const inMonth = day.getMonth() === model.month;
				return h.div
					.key(key)
					.class(ui.calendarCell(inMonth))
					.children(
						h.div.class("flex items-center justify-between mb-1").children(
							h.span
								.class(ui.calendarDate(key === today, inMonth))
								.children(String(day.getDate())),
							h.button
								.attr("type", "button")
								.class(ui.calendarAdd)
								.attr("title", "Add record")
								.attr("aria-label", `Add record on ${key}`)
								.on("click", Msg.ClickedAddDay({ day: key }))
								.children("+"),
						),
						h.div.class("flex flex-col gap-0.5").children(
							(byDay.get(key) ?? []).map((row) =>
								h.button
									.key(row.record.id)
									.attr("type", "button")
									.class(ui.calendarChip)
									.attr("title", row.record.title)
									.on(
										"click",
										Msg.ClickedOpenRecord({ recordId: row.record.id }),
									)
									.children(row.record.title || "Untitled"),
							),
						),
					);
			}),
		),
	];
};

/** Narrow: records by day, undated last; the date field is a strip. */
const agenda = (
	h: H,
	{
		rows,
		dateFields,
		dateField,
		panelId,
		shown,
		relationTitles,
		names,
		today,
	}: {
		rows: ReadonlyArray<Row>;
		dateFields: ReadonlyArray<Field>;
		dateField: Field;
		panelId: string;
		/** Properties beside a title: few, this is 390px. */
		shown: ReadonlyArray<Field>;
		relationTitles: { readonly [id: string]: string };
		names: Parameters<typeof CellDisplay>[4];
		today: string;
	},
) => {
	const groups = buildAgenda(rows, dateField.name);
	return h.div.class("db-ruler").children(
		dateFields.length > 1 &&
			strip(h, {
				label: "Date field",
				panelId,
				index: Math.max(
					0,
					dateFields.findIndex((f) => f.id === dateField.id),
				),
				items: dateFields.map((f) => ({
					key: f.id,
					label: [h.span.class("g").children("▤"), f.name],
				})),
				select: (index) =>
					Msg.PickedDateField({ fieldId: dateFields[index]?.id ?? "" }),
			}),
		h.div
			.class("db-strip-caption")
			.children(
				h.span.children("agenda"),
				h.span.children("·"),
				h.span.children(dateField.name),
				h.span
					.class("right")
					.children(
						`${rows.length} ${rows.length === 1 ? "record" : "records"}`,
					),
				h.button
					.attr("type", "button")
					.class("db-strip-new")
					.on("click", Msg.ClickedNew())
					.children("+ New"),
			),
		h.div.attr("id", panelId).children(
			groups.length === 0 &&
				h.div.class("db-ruler-empty").children("No records yet."),
			groups.map((g) =>
				h.section
					.key(g.day ?? "__undated__")
					.class("db-agenda-day")
					.children(
						h.h3
							.class(g.day === today ? "is-today" : "")
							.children(
								g.day === null ? "No date" : formatAgendaDay(g.day),
								h.span.children(String(g.rows.length)),
							),
						g.rows.map((row) =>
							h.button
								.key(row.record.id)
								.attr("type", "button")
								.class("db-agenda-row")
								.on("click", Msg.ClickedOpenRecord({ recordId: row.record.id }))
								.children(
									h.span.class("t").children(row.record.title || "Untitled"),
									h.span
										.class("f")
										.children(
											shown
												.filter(
													(f) =>
														f.type === "checkbox" ||
														Boolean(row.values[f.name]),
												)
												.map((f) =>
													h.span
														.key(f.id)
														.children(
															CellDisplay(
																h,
																f,
																row.values,
																relationTitles,
																names,
															),
														),
												),
										),
								),
						),
					),
			),
		),
	);
};

export const CalendarView = CalendarViewNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			AddDayRecord.layer,
			GoToRecordPage.layer,
			WorkspaceMembers.layer,
			WorkspacePages.layer,
		),
	),
);
