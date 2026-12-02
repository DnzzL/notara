import { Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import {
	type FilterOperator,
	OPERATOR_LABELS,
	operatorsForFieldType,
} from "#filter-engine";
import { BoardView } from "./BoardView.ts";
import { CalendarView } from "./CalendarView.ts";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
} from "./DatabaseProvider.ts";
import {
	DatabaseSummary,
	type Field,
	groupField,
	ViewType,
} from "./dbDomain.ts";
import { ShowTitle } from "./dbFields.ts";
import { DatabaseRows, PageDatabases } from "./dbQueries.ts";
import { ui } from "./dbUi.ts";
import { viewTypeTabs } from "./dbViewTypes.ts";
import { failureLabel } from "./failure.ts";
import { RecordPanel } from "./RecordPanel.ts";
import { TableView } from "./TableView.ts";
import * as kit from "./ui/index.ts";
import { ViewSwitcher } from "./ViewSwitcher.ts";

// ── Toolbar ──────────────────────────────────────────────────────────────────

/** A filter's starting value, as packages/app's QueryBar picks it. */
const defaultFilter = (field: Field) => {
	const operator = operatorsForFieldType(field.type)[0] ?? "contains";
	return {
		fieldId: field.id,
		operator,
		value:
			field.type === "checkbox"
				? "true"
				: field.type === "select" || field.type === "multiSelect"
					? (field.options?.[0] ?? "")
					: "",
	};
};

export const DatabaseToolbarMessage = UiSchema.TaggedEnum({
	ClickedFields: {},
	ToggledField: { fieldId: Schema.String },
	ClickedViewType: { viewType: ViewType },
	ChangedGroupBy: { value: Schema.String },
	ClickedAddFilter: {},
	ChangedFilterField: { index: Schema.Number, fieldId: Schema.String },
	ChangedFilterOperator: { index: Schema.Number, operator: Schema.String },
	ChangedFilterValue: { index: Schema.Number, value: Schema.String },
	ClickedRemoveFilter: { index: Schema.Number },
	ClickedAddSort: {},
	ChangedSortField: { index: Schema.Number, fieldId: Schema.String },
	ChangedSortDirection: { index: Schema.Number, direction: Schema.String },
	ClickedRemoveSort: { index: Schema.Number },
});
const Msg = DatabaseToolbarMessage;

const StrokeIcon = <M>(
	h: Html.H<M>,
	d: string,
	size = "14",
	opacity?: number,
) =>
	h.svg
		.attr("width", size)
		.attr("height", size)
		.attr("viewBox", "0 0 16 16")
		.attr("fill", "currentColor")
		.style(opacity === undefined ? {} : { opacity: String(opacity) })
		.children(
			h.path
				.attr("d", d)
				.attr("stroke", "currentColor")
				.attr("stroke-width", size === "10" ? "2" : "1.5")
				.attr("fill", "none")
				.attr("stroke-linecap", "round")
				.attr("stroke-linejoin", "round"),
		);

const CHIPS_LABEL = {
	fontSize: "12px",
	color: "var(--text-2)",
	fontWeight: "500",
	marginRight: "4px",
} as const;
const FILTER_ICON = "M2 3h12M4 8h8M6 13h4";
const SORT_ICON = "M4 3v10M4 3l-2 2M4 3l2 2M12 13V3M12 13l-2-2M12 13l2-2";

const FieldOptions = <M>(h: Html.H<M>, fields: ReadonlyArray<Field>) => [
	h.option.key("").attr("value", "").children("Field"),
	...fields.map((f) => h.option.key(f.id).attr("value", f.id).children(f.name)),
];

const Remove = <M>(h: Html.H<M>, message: M) =>
	kit
		.button(h, { look: "iconGhost" })
		.attr("aria-label", "Remove")
		.on("click", message)
		.children("×");

const FilterValue = <M>(
	h: Html.H<M>,
	field: Field | undefined,
	index: number,
	value: string,
	toMessage: (index: number, value: string) => M,
) => {
	const onValue = ({ value }: { value: string }) => toMessage(index, value);
	if (field?.type === "checkbox")
		return kit
			.select(h, { look: "filterSm" })
			.attr("aria-label", "Filter value")
			.value(value || "true")
			.on("change", onValue)
			.children(
				h.option.attr("value", "true").children("Checked"),
				h.option.attr("value", "false").children("Unchecked"),
			);
	if (field?.type === "select" || field?.type === "multiSelect")
		return kit
			.select(h, { look: "filterSm" })
			.attr("aria-label", "Filter value")
			.value(value)
			.on("change", onValue)
			.children(
				h.option.key("").attr("value", "").children("Value"),
				...(field.options ?? []).map((o) =>
					h.option.key(o).attr("value", o).children(o),
				),
			);
	return kit
		.input(h, {
			look:
				field?.type === "number"
					? "filterNumber"
					: field?.type === "date"
						? "filterDate"
						: "filterText",
		})
		.attr(
			"type",
			field?.type === "number"
				? "number"
				: field?.type === "date"
					? "date"
					: "text",
		)
		.attr("aria-label", "Filter value")
		.attr("placeholder", "Value")
		.value(value)
		.on("input", onValue);
};

export const DatabaseToolbar = Html.component({
	name: "DatabaseToolbar",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	/** The board's Fields menu. */
	model: Schema.Struct({ fieldsOpen: Schema.Boolean }),
	message: DatabaseToolbarMessage,
	reads: { provider: DatabaseProvider },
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
	init: () => ({ fieldsOpen: false }),
	update: ($, message) => {
		const send = (m: typeof DatabaseProviderMessage.Type) =>
			$.send(DatabaseProvider, m);
		const fields = AsyncResult.isSuccess($.queries.contents)
			? $.queries.contents.value.fields
			: [];
		const { filters, sorts } = $.reads.provider;
		return Msg.match(message, {
			ClickedFields: () => $.evolve({ fieldsOpen: !$.model.fieldsOpen }),
			ToggledField: ({ fieldId }) =>
				send(DatabaseProviderMessage.ToggledField({ fieldId })),
			ClickedViewType: ({ viewType }) =>
				send(DatabaseProviderMessage.PickedViewType({ viewType })),
			ChangedGroupBy: ({ value }) =>
				send(
					DatabaseProviderMessage.PickedGroupBy({
						fieldId: value === "" ? null : value,
					}),
				),
			ClickedAddFilter: () =>
				fields[0] === undefined
					? $.model
					: send(
							DatabaseProviderMessage.AddedFilter({
								filter: defaultFilter(fields[0]),
							}),
						),
			ChangedFilterField: ({ index, fieldId }) => {
				const field = fields.find((f) => f.id === fieldId);
				return field === undefined
					? $.model
					: send(
							DatabaseProviderMessage.ChangedFilter({
								index,
								filter: defaultFilter(field),
							}),
						);
			},
			ChangedFilterOperator: ({ index, operator }) => {
				const filter = filters[index];
				return filter === undefined
					? $.model
					: send(
							DatabaseProviderMessage.ChangedFilter({
								index,
								filter: { ...filter, operator: operator as FilterOperator },
							}),
						);
			},
			ChangedFilterValue: ({ index, value }) => {
				const filter = filters[index];
				return filter === undefined
					? $.model
					: send(
							DatabaseProviderMessage.ChangedFilter({
								index,
								filter: { ...filter, value },
							}),
						);
			},
			ClickedRemoveFilter: ({ index }) =>
				send(DatabaseProviderMessage.RemovedFilter({ index })),
			ClickedAddSort: () =>
				send(
					DatabaseProviderMessage.AddedSort({
						sort: { fieldId: fields[0]?.id ?? "", direction: "asc" },
					}),
				),
			ChangedSortField: ({ index, fieldId }) => {
				const sort = sorts[index];
				return sort === undefined
					? $.model
					: send(
							DatabaseProviderMessage.ChangedSort({
								index,
								sort: { ...sort, fieldId },
							}),
						);
			},
			ChangedSortDirection: ({ index, direction }) => {
				const sort = sorts[index];
				return sort === undefined
					? $.model
					: send(
							DatabaseProviderMessage.ChangedSort({
								index,
								sort: {
									...sort,
									direction: direction === "desc" ? "desc" : "asc",
								},
							}),
						);
			},
			ClickedRemoveSort: ({ index }) =>
				send(DatabaseProviderMessage.RemovedSort({ index })),
		});
	},
	view: (h, model) => {
		const state = h.reads.provider;
		const contents = AsyncResult.isSuccess(h.queries.contents)
			? h.queries.contents.value
			: { fields: [] };
		const { fields } = contents;
		const board = state.viewType === "board";
		const switcher = ViewSwitcher(h, { props: h.props });

		const tabs = viewTypeTabs(h, state.viewType, (viewType) =>
			Msg.ClickedViewType({ viewType }),
		);

		const groupBy =
			board &&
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
					h.span.style({ fontWeight: "500" }).children("Group by:"),
					kit
						.select(h, { look: "groupBy" })
						.attr("name", "board-group-by")
						.attr("aria-label", "Group by")
						.value(
							fields.find((f) => f.id === state.groupByFieldId)?.id ??
								fields.find((f) => f.type === "select")?.id ??
								"",
						)
						.on("change", ({ value }) => Msg.ChangedGroupBy({ value }))
						.children(
							h.option.key("").attr("value", "").children("None"),
							...fields.map((f) =>
								h.option
									.key(f.id)
									.attr("value", f.id)
									.children(`${f.name} (${f.type})`),
							),
						),
				);

		// packages/app's board Fields picker: which properties a card shows.
		const grouped = groupField(fields, state.groupByFieldId);
		const cardFields = fields.filter((f) => f.id !== grouped?.id);
		const hiddenCount = fields.filter((f) =>
			state.boardHidden.includes(f.id),
		).length;
		const fieldsMenu =
			board &&
			h.div.style({ marginLeft: "8px", position: "relative" }).children(
				kit
					.button(h, { look: "ghost" })
					.attr("aria-expanded", model.fieldsOpen ? "true" : "false")
					.on("click", Msg.ClickedFields())
					.children(
						"Fields",
						hiddenCount > 0 ? ` (${hiddenCount} hidden)` : "",
					),
				model.fieldsOpen &&
					h.div
						.class(
							"absolute top-[calc(100%+6px)] left-0 z-[200] bg-surface border border-border-mid rounded p-2.5 min-w-[200px] shadow-[var(--shadow-lg)]",
						)
						.attr("role", "group")
						.attr("aria-label", "Card fields")
						.onMount(kit.FitInViewport())
						.children(
							h.div
								.class(
									"text-[11px] font-bold text-text-3 uppercase tracking-[0.07em] mb-2",
								)
								.children("Card fields"),
							...cardFields.map((f) =>
								h.label
									.key(f.id)
									.class(
										"flex items-center gap-2 py-[5px] cursor-pointer text-[13px] text-text rounded",
									)
									.children(
										kit
											.input(h)
											.attr("type", "checkbox")
											.attr("name", "field-visibility")
											.attr("aria-label", f.name)
											.checked(!state.boardHidden.includes(f.id))
											.on("change", Msg.ToggledField({ fieldId: f.id })),
										h.span.children(f.name),
										h.span
											.class(
												"ml-auto text-[11px] text-text-3 bg-surface-3 px-1.5 py-px rounded",
											)
											.children(f.type),
									),
							),
							cardFields.length === 0 &&
								h.div
									.style({
										fontSize: "12px",
										color: "var(--text-3)",
										padding: "4px 0",
									})
									.children("No fields to configure"),
						),
			);

		const filterBar =
			state.filters.length === 0
				? kit
						.button(h, { look: "ghost" })
						.on("click", Msg.ClickedAddFilter())
						.children(StrokeIcon(h, FILTER_ICON), "Filter")
				: h.div.class(ui.chips).children(
						h.span.style(CHIPS_LABEL).children("Filter"),
						...state.filters.map((filter, index) => {
							const field = fields.find((f) => f.id === filter.fieldId);
							return h.div
								.key(`${filter.fieldId}-${index}`)
								.class(ui.chip)
								.children(
									kit
										.select(h, { look: "filterMd" })
										.attr("aria-label", "Filter field")
										.value(filter.fieldId)
										.on("change", ({ value }) =>
											Msg.ChangedFilterField({ index, fieldId: value }),
										)
										.children(FieldOptions(h, fields)),
									kit
										.select(h, { look: "filterMd" })
										.attr("aria-label", "Filter operator")
										.value(filter.operator)
										.on("change", ({ value }) =>
											Msg.ChangedFilterOperator({ index, operator: value }),
										)
										.children(
											operatorsForFieldType(field?.type ?? "text").map((op) =>
												h.option
													.key(op)
													.attr("value", op)
													.children(OPERATOR_LABELS[op]),
											),
										),
									filter.operator !== "is_empty" &&
										filter.operator !== "is_not_empty" &&
										FilterValue(h, field, index, filter.value, (i, value) =>
											Msg.ChangedFilterValue({ index: i, value }),
										),
									Remove(h, Msg.ClickedRemoveFilter({ index })),
								);
						}),
						kit
							.button(h, { look: "ghost" })
							.on("click", Msg.ClickedAddFilter())
							.children("+ Add filter"),
					);

		const sortBar =
			state.sorts.length === 0
				? kit
						.button(h, { look: "ghost" })
						.on("click", Msg.ClickedAddSort())
						.children(StrokeIcon(h, SORT_ICON), "Sort")
				: h.div.class(ui.chips).children(
						h.span.style(CHIPS_LABEL).children("Sort"),
						...state.sorts.map((sort, index) =>
							h.div
								.key(`${sort.fieldId}-${index}`)
								.class(ui.chip)
								.children(
									kit
										.select(h, { look: "filterMd" })
										.attr("aria-label", "Sort field")
										.value(sort.fieldId)
										.on("change", ({ value }) =>
											Msg.ChangedSortField({ index, fieldId: value }),
										)
										.children(FieldOptions(h, fields)),
									kit
										.select(h, { look: "filterMd" })
										.attr("aria-label", "Sort direction")
										.value(sort.direction)
										.on("change", ({ value }) =>
											Msg.ChangedSortDirection({ index, direction: value }),
										)
										.children(
											h.option.attr("value", "asc").children("Ascending"),
											h.option.attr("value", "desc").children("Descending"),
										),
									Remove(h, Msg.ClickedRemoveSort({ index })),
								),
						),
						kit
							.button(h, { look: "ghost" })
							.on("click", Msg.ClickedAddSort())
							.children("+ Add sort"),
					);

		return h.div.class(ui.toolbar).children(
			h.div.class(ui.toolbarControls).children(
				switcher,
				tabs,
				groupBy,
				fieldsMenu,
				h.div
					.style({
						marginLeft: board ? "12px" : "16px",
						display: "flex",
						alignItems: "center",
						gap: "12px",
						flexWrap: "wrap",
					})
					.children(filterBar, sortBar),
				h.props.database.titleHidden &&
					ShowTitle(h, {
						key: "show-title",
						props: {
							workspaceId: h.props.workspaceId,
							database: h.props.database,
						},
					}),
			),
			h.span
				.class("db-toolbar-name")
				.children(h.props.database.name || "Untitled"),
		);
	},
});

// ── One database on a page ───────────────────────────────────────────────────

export const DatabaseViewNoDeps = Html.component({
	name: "DatabaseView",
	props: Schema.Struct({
		workspaceId: Schema.String,
		pageId: Schema.String,
		databaseId: Schema.String,
	}),
	model: Schema.Null,
	message: Schema.Never,
	queries: {
		databases: {
			query: PageDatabases,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.pageId,
			}),
		},
		contents: {
			query: DatabaseRows,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				databaseId: props.databaseId,
			}),
		},
	},
}).make({
	init: () => null,
	update: ($) => $.model,
	view: (h) => {
		const { workspaceId, databaseId } = h.props;
		const loaded =
			AsyncResult.isSuccess(h.queries.databases) &&
			AsyncResult.isSuccess(h.queries.contents)
				? {
						database: h.queries.databases.value.find(
							(d) => d.id === databaseId,
						),
						views: h.queries.contents.value.views,
					}
				: null;
		const failed = AsyncResult.isFailure(h.queries.databases)
			? h.queries.databases
			: AsyncResult.isFailure(h.queries.contents)
				? h.queries.contents
				: null;
		if (failed !== null) {
			const label = failureLabel("Could not load this database", failed);
			return h.p
				.class("auth-error")
				.attr("role", "alert")
				.attr("title", label)
				.attr("aria-label", label)
				.children("Could not load this database");
		}
		if (loaded === null)
			return h.p.attr("aria-busy", "true").children("Loading…");
		const { database, views } = loaded;
		if (database === undefined) return h.p.children("");
		return DatabaseProvider(h, {
			key: database.id,
			props: {
				initialView: views.find((v) => v.isDefault) ?? views[0] ?? null,
			},
			view: (databaseProvider) =>
				h.div
					.class("w-full")
					.attr("data-database-view", "")
					.children(
						databaseProvider.viewType === "calendar"
							? CalendarView(h, { props: { workspaceId, database } })
							: [
									DatabaseToolbar(h, { props: { workspaceId, database } }),
									databaseProvider.viewType === "board"
										? BoardView(h, { props: { workspaceId, database } })
										: TableView(h, { props: { workspaceId, database } }),
								],
						databaseProvider.openRecordId !== null &&
							RecordPanel(h, {
								key: databaseProvider.openRecordId,
								props: {
									workspaceId,
									database,
									recordId: databaseProvider.openRecordId,
								},
							}),
					),
		});
	},
});

export const DatabaseView = DatabaseViewNoDeps.pipe(
	Component.provide([PageDatabases.layer, DatabaseRows.layer]),
);
