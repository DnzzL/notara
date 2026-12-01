import { Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { parseViewConfig } from "#view-config";
import { parseBlockJson } from "./BlockRenderers.ts";
import { type Row, visibleRows } from "./dbDomain.ts";
import { AllDatabases, DatabaseRows } from "./dbQueries.ts";

// packages/app's blocks/view-reference-block.tsx: a saved view of a database
// from another page, read-only, or the picker that chooses it.

type Target = { databaseId: string; viewId: string };

const targetOf = (content: string): Target | null => {
	const t = parseBlockJson<Partial<Target>>(content);
	return typeof t?.databaseId === "string" && typeof t.viewId === "string"
		? { databaseId: t.databaseId, viewId: t.viewId }
		: null;
};

export const ViewReferenceMessage = UiSchema.TaggedEnum({
	ChangedDatabase: { value: Schema.String },
	ChangedView: { value: Schema.String },
	ClickedCancel: {},
	ClickedInsert: {},
});

export const ViewReferenceEvents = UiSchema.TaggedEnum({
	/** The block's new content. */
	Changed: { content: Schema.String },
});

const BOX =
	"border border-border rounded-lg p-4 my-1 bg-surface-2 text-text-3 text-[13px] text-center";
const SELECT =
	"w-full border border-border rounded px-2 py-1.5 text-[13px] bg-surface-2 text-text outline-none";

export const ViewReferenceBlockNoDeps = Html.component({
	name: "ViewReferenceBlock",
	props: Schema.Struct({ workspaceId: Schema.String, content: Schema.String }),
	model: Schema.Struct({
		picking: Schema.Boolean,
		databaseId: Schema.String,
		viewId: Schema.String,
	}),
	message: ViewReferenceMessage,
	events: ViewReferenceEvents,
	restore: false,
	queries: {
		databases: {
			query: AllDatabases,
			args: ({ props, model }) =>
				model.picking ? { workspaceId: props.workspaceId } : undefined,
		},
		// The picked database's views while picking, else the shown one's rows.
		contents: {
			query: DatabaseRows,
			args: ({ props, model }) => {
				const databaseId = model.picking
					? model.databaseId
					: (targetOf(props.content)?.databaseId ?? "");
				return databaseId === ""
					? undefined
					: { workspaceId: props.workspaceId, databaseId };
			},
		},
	},
}).make({
	init: ($) => {
		const target = targetOf($.props.content);
		return {
			picking: target === null,
			databaseId: target?.databaseId ?? "",
			viewId: target?.viewId ?? "",
		};
	},
	update: {
		ChangedDatabase: ($, { value }) =>
			$.evolve({ databaseId: value, viewId: "" }),
		ChangedView: ($, { value }) => $.evolve({ viewId: value }),
		ClickedCancel: ($) => $.evolve({ picking: false }),
		ClickedInsert: ($) =>
			$.model.databaseId === "" || $.model.viewId === ""
				? $.model
				: $.evolve({ picking: false }).emit(
						ViewReferenceEvents.Changed({
							content: JSON.stringify({
								databaseId: $.model.databaseId,
								viewId: $.model.viewId,
							}),
						}),
					),
	},
	view: (h, model) => {
		const contents = h.queries.contents;
		if (model.picking) {
			const databases = AsyncResult.isSuccess(h.queries.databases)
				? h.queries.databases.value
				: [];
			const views =
				model.databaseId !== "" && AsyncResult.isSuccess(contents)
					? contents.value.views
					: [];
			return h.div
				.class("bg-surface border border-border rounded-lg p-3 my-1")
				.children(
					h.div
						.class("text-[13px] font-medium mb-2")
						.children("Reference a saved view"),
					h.select
						.class(`${SELECT} mb-1.5`)
						.attr("name", "view-ref-db")
						.attr("aria-label", "Database")
						.value(model.databaseId)
						.on("change", ({ value }) =>
							ViewReferenceMessage.ChangedDatabase({ value }),
						)
						.children(
							h.option.attr("value", "").children("Select a database…"),
							databases.map((db) =>
								h.option
									.key(db.id)
									.attr("value", db.id)
									.children(db.name || "Untitled"),
							),
						),
					h.select
						.class(`${SELECT} mb-2`)
						.attr("name", "view-ref-view")
						.attr("aria-label", "View")
						.attr("disabled", model.databaseId === "" ? "" : undefined)
						.value(model.viewId)
						.on("change", ({ value }) =>
							ViewReferenceMessage.ChangedView({ value }),
						)
						.children(
							h.option.attr("value", "").children("Select a view…"),
							views.map((v) =>
								h.option.key(v.id).attr("value", v.id).children(v.name),
							),
						),
					h.div.class("flex gap-1.5 justify-end").children(
						h.button
							.class(
								"bg-transparent border border-border rounded px-2 py-1 text-[12px] cursor-pointer text-text-2 hover:bg-surface-3",
							)
							.attr("type", "button")
							.on("click", ViewReferenceMessage.ClickedCancel())
							.children("Cancel"),
						h.button
							.class(
								"bg-accent text-white border-none rounded px-2 py-1 text-[12px] cursor-pointer hover:opacity-90 disabled:opacity-50",
							)
							.attr("type", "button")
							.attr(
								"disabled",
								model.databaseId === "" || model.viewId === "" ? "" : undefined,
							)
							.on("click", ViewReferenceMessage.ClickedInsert())
							.children("Insert"),
					),
				);
		}
		const target = targetOf(h.props.content);
		if (target === null) return h.div;
		if (AsyncResult.isFailure(contents))
			return h.div
				.class(BOX)
				.children(
					h.div.class("mb-1").children("🔒"),
					h.div.children("Failed to load view"),
				);
		if (!AsyncResult.isSuccess(contents))
			return h.div.class(BOX).children("Loading…");
		const view = contents.value.views.find((v) => v.id === target.viewId);
		if (view === undefined)
			return h.div
				.class(BOX)
				.children(
					h.div.class("mb-1").children("🔒"),
					h.div.children("View not found"),
				);
		const config = parseViewConfig(view.config);
		const { fields } = contents.value;
		const rows = visibleRows(contents.value, config.filters, config.sorts);
		const title = fields[0];
		const data = fields.slice(1);

		if (view.type === "board") {
			const group = fields.find((f) => f.id === view.groupByFieldId);
			const groups = new Map<string, Array<Row>>();
			for (const r of rows) {
				const key =
					group === undefined
						? "Records"
						: String(r.values[group.name] ?? r.record.title ?? "No group");
				groups.set(key, [...(groups.get(key) ?? []), r]);
			}
			return h.div.class("flex gap-3 overflow-x-auto my-1 pb-2").children(
				[...groups].map(([key, groupRows]) =>
					h.div
						.key(key)
						.class(
							"bg-surface-2 border border-border rounded-lg min-w-[220px] max-w-[300px] shrink-0",
						)
						.children(
							h.div
								.class(
									"px-2.5 py-1.5 text-[12px] font-semibold text-text-3 uppercase tracking-wider border-b border-border truncate",
								)
								.children(
									key,
									h.span
										.class("ml-1.5 text-text-3 font-normal")
										.children(String(groupRows.length)),
								),
							h.div.class("p-1.5 space-y-1").children(
								groupRows.map(({ record, values }) =>
									h.div
										.key(record.id)
										.class(
											"bg-surface border border-border rounded px-2.5 py-2 text-[13px] cursor-default hover:bg-surface-3 transition-colors",
										)
										.children(
											h.div
												.class("font-medium text-text truncate")
												.children(record.title || "Untitled"),
											data.length > 0 &&
												h.div
													.class("text-[11px] text-text-3 mt-0.5 truncate")
													.children(
														data
															.slice(0, 2)
															.map((f) => String(values[f.name] ?? ""))
															.filter(Boolean)
															.join(" · "),
													),
										),
								),
							),
						),
				),
			);
		}

		if (view.type === "calendar") {
			const date = fields.find((f) => f.type === "date");
			const months = new Map<string, Array<Row>>();
			for (const r of rows) {
				const value =
					date === undefined ? "" : String(r.values[date.name] ?? "");
				const key = value === "" ? "No date" : value.slice(0, 7);
				months.set(key, [...(months.get(key) ?? []), r]);
			}
			return h.div.class("my-1 space-y-3").children(
				[...months].map(([month, monthRows]) =>
					h.div.key(month).children(
						h.div
							.class("text-[13px] font-semibold text-text-2 px-1 py-1")
							.children(
								month,
								h.span
									.class("ml-1.5 text-text-3 font-normal text-[12px]")
									.children(String(monthRows.length)),
							),
						h.div.class("space-y-0.5").children(
							monthRows.map(({ record, values }) =>
								h.div
									.key(record.id)
									.class(
										"flex items-center gap-2 px-2 py-1 text-[13px] hover:bg-surface-2 rounded transition-colors",
									)
									.children(
										h.div.class("w-2 h-2 rounded-full bg-accent-dim shrink-0"),
										h.span
											.class("text-text truncate")
											.children(record.title || "Untitled"),
										date !== undefined &&
											h.span
												.class("text-text-3 text-[11px] shrink-0 ml-auto")
												.children(String(values[date.name] ?? "")),
									),
							),
						),
					),
				),
				rows.length === 0 &&
					h.div
						.class("text-text-3 text-[13px] text-center py-4")
						.children("No records found"),
			);
		}

		const TH =
			"text-left font-medium text-text-3 text-[11px] uppercase tracking-wider px-2 py-1.5 border-b border-border";
		const TD =
			"px-2 py-1.5 border-b border-border max-w-[200px] overflow-hidden text-ellipsis whitespace-nowrap";
		return h.div.class("overflow-x-auto my-1").children(
			h.table.class("w-full border-collapse text-[13px]").children(
				h.thead.children(
					h.tr.children(
						title !== undefined && h.th.class(TH).children(title.name),
						data.map((f) => h.th.key(f.id).class(TH).children(f.name)),
					),
				),
				h.tbody.children(
					rows.map(({ record, values }) =>
						h.tr
							.key(record.id)
							.class("hover:bg-surface-2 transition-colors")
							.children(
								title !== undefined &&
									h.td.class(`${TD} text-text`).children(record.title || ""),
								data.map((f) =>
									h.td
										.key(f.id)
										.class(`${TD} text-text-2`)
										.children(String(values[f.name] ?? "")),
								),
							),
					),
					rows.length === 0 &&
						h.tr.children(
							h.td
								.class("text-center text-text-3 text-[12px] py-4")
								.attr("colspan", String(fields.length))
								.children("No records found"),
						),
				),
			),
		);
	},
});

export const ViewReferenceBlock = ViewReferenceBlockNoDeps.pipe(
	Component.provide([AllDatabases.layer, DatabaseRows.layer]),
);
