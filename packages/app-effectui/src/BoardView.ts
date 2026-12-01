import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
} from "./DatabaseProvider.ts";
import { DbApi } from "./DbApi.ts";
import { CellDisplay, SelectPill } from "./dbCells.ts";
import {
	boardColumns,
	DatabaseSummary,
	type Field,
	groupField,
	NO_VALUE,
	RecordsTag,
	type Row,
	UNGROUPED,
	visibleRows,
} from "./dbDomain.ts";
import { namesOf, sourcesOf } from "./dbEditors.ts";
import { DatabaseRows } from "./dbQueries.ts";
import { COMPACT, strip } from "./dbStrip.ts";
import { ui } from "./dbUi.ts";
import { WorkspacePages } from "./queries.ts";
import { GoToRecordPage, goToRecordPage, pushPage } from "./RecordPanel.ts";
import { WorkspaceMembers } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

const CARD = "application/x-notara-record";

export const BoardMessage = UiSchema.TaggedEnum({
	ClickedNewCard: { column: Schema.String },
	DroppedCard: { recordId: Schema.String, column: Schema.String },
	EnteredColumn: { column: Schema.String },
	LeftColumn: { column: Schema.String },
	ChangedCompact: { compact: Schema.Boolean },
	SelectedGroup: { index: Schema.Number },
	ClickedOpenRecord: { recordId: Schema.String },
	OpenedPage: { slug: Schema.String, pageId: Schema.String },
	CreatedCard: { recordId: Schema.String },
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});

const done = Effect.match({
	onSuccess: () => BoardMessage.SucceededWrite(),
	onFailure: (e: { readonly message: string }) =>
		BoardMessage.FailedWrite({ reason: e.message }),
});

/** The value a card takes in a column; empty for the no-value column. */
const columnValue = (column: string) => (column === NO_VALUE ? "" : column);

export class MoveCard extends Command.Service<MoveCard>()("notara/MoveCard", {
	args: {
		workspaceId: Schema.String,
		recordId: Schema.String,
		fieldId: Schema.String,
		value: Schema.String,
	},
	success: BoardMessage,
	invalidates: () => [RecordsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, recordId, fieldId, value }) =>
				api.setValue(workspaceId, recordId, fieldId, value).pipe(done);
		}),
	);
}

export class AddCard extends Command.Service<AddCard>()("notara/AddCard", {
	args: {
		workspaceId: Schema.String,
		databaseId: Schema.String,
		initial: Schema.NullOr(
			Schema.Struct({ fieldId: Schema.String, value: Schema.String }),
		),
	},
	success: BoardMessage,
	invalidates: () => [RecordsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, initial }) =>
				api.createRecord(workspaceId, databaseId, initial).pipe(
					Effect.match({
						onSuccess: (recordId) => BoardMessage.CreatedCard({ recordId }),
						onFailure: (e) => BoardMessage.FailedWrite({ reason: e.message }),
					}),
				);
		}),
	);
}

/** A multiSelect column is several values joined: only select moves cards. */
const movable = (field: Field | null): field is Field =>
	field?.type === "select";

export const BoardViewNoDeps = Html.component({
	name: "BoardView",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Struct({
		over: Schema.NullOr(Schema.String),
		/** Below packages/app's 880px breakpoint: one group at a time. */
		compact: Schema.Boolean,
		group: Schema.Number,
	}),
	message: BoardMessage,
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
		// Names for people and page cells.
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
	init: () => ({ over: null, compact: false, group: 0 }),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery(COMPACT, (compact) =>
			BoardMessage.ChangedCompact({ compact }),
		),
	],
	update: ($, message) => {
		const { workspaceId, database } = $.props;
		const field = AsyncResult.isSuccess($.queries.contents)
			? groupField(
					$.queries.contents.value.fields,
					$.reads.provider.groupByFieldId,
				)
			: null;
		return BoardMessage.match(message, {
			ClickedNewCard: ({ column }) =>
				$.run(
					AddCard.make({
						workspaceId,
						databaseId: database.id,
						initial:
							field === null || column === UNGROUPED || column === NO_VALUE
								? null
								: { fieldId: field.id, value: column },
					}),
				),
			DroppedCard: ({ recordId, column }) =>
				!movable(field)
					? $.evolve({ over: null })
					: $.evolve({ over: null }).run(
							MoveCard.make({
								workspaceId,
								recordId,
								fieldId: field.id,
								value: columnValue(column),
							}),
						),
			EnteredColumn: ({ column }) => $.evolve({ over: column }),
			LeftColumn: ({ column }) =>
				$.model.over === column ? $.evolve({ over: null }) : $.model,
			ChangedCompact: ({ compact }) => $.evolve({ compact }),
			SelectedGroup: ({ index }) => $.evolve({ group: index }),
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
							goToRecordPage<typeof BoardMessage.Type>(
								{ workspaceId, recordId, pageId },
								(route) => BoardMessage.OpenedPage(route),
								(reason) => BoardMessage.FailedWrite({ reason }),
							),
						);
			},
			OpenedPage: ({ slug, pageId }) => $.run(pushPage(slug, pageId)),
			// On a phone a new card opens in the record panel, as MobileBoard does.
			CreatedCard: ({ recordId }) =>
				$.model.compact
					? $.send(
							DatabaseProvider,
							DatabaseProviderMessage.OpenedRecord({ recordId }),
						)
					: $.model,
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
		if (!AsyncResult.isSuccess(h.queries.contents))
			return h.p.attr("aria-busy", "true").children("Loading…");
		const contents = h.queries.contents.value;
		const { filters, sorts, groupByFieldId, boardHidden } = h.reads.provider;
		const field = groupField(contents.fields, groupByFieldId);
		const rows = visibleRows(contents, filters, sorts);
		const shown = contents.fields.filter(
			(f) => f.id !== field?.id && !boardHidden.includes(f.id),
		);
		const canMove = movable(field);
		const names = namesOf(sourcesOf(h.queries, contents));

		const card = (row: Row) =>
			h.div
				.key(row.record.id)
				.class(ui.card)
				.draggable({ [CARD]: row.record.id })
				.children(
					h.button
						.attr("type", "button")
						.class(
							`${ui.openRecord} absolute top-1.5 right-1.5 z-[1] ${row.record.pageId === null ? "opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : ""}`,
						)
						.attr(
							"title",
							row.record.pageId === null ? "Open record" : "Open page",
						)
						.attr("aria-label", `Open ${row.record.title || "Untitled"}`)
						.on(
							"click",
							BoardMessage.ClickedOpenRecord({ recordId: row.record.id }),
						)
						.children(row.record.pageId === null ? "↗" : "📄"),
					h.span.class(ui.cardTitle).children(row.record.title || "Untitled"),
					h.div
						.style({
							marginTop: "8px",
							display: "flex",
							flexDirection: "column",
							gap: "4px",
						})
						.children(
							shown
								.filter((f) => {
									const v = row.values[f.name];
									return (
										f.type === "checkbox" ||
										f.type === "formula" ||
										(v !== null &&
											v !== undefined &&
											v !== "" &&
											!(Array.isArray(v) && v.length === 0))
									);
								})
								.map((f) =>
									h.div
										.key(f.id)
										.class(ui.cardProp)
										.children(
											h.span.class(ui.cardPropName).children(f.name),
											CellDisplay(
												h,
												f,
												row.values,
												contents.relationTitles,
												names,
											),
										),
								),
						),
				);

		const column = ({
			key,
			rows,
		}: {
			key: string;
			rows: ReadonlyArray<Row>;
		}) => {
			const options = field?.options ?? [];
			const base = h.div.key(key).class(ui.column).attr("data-column-id", key);
			return (
				canMove
					? base
							.dropTarget({ accepts: [CARD], dropEffect: "move" })
							.on("dragenter", BoardMessage.EnteredColumn({ column: key }))
							.on("dragleave", BoardMessage.LeftColumn({ column: key }))
							.on("drop", ({ data }) => {
								const recordId = data[CARD];
								return recordId === undefined
									? undefined
									: BoardMessage.DroppedCard({ recordId, column: key });
							})
					: base
			).children(
				h.h3
					.class(ui.columnHead)
					.children(
						field?.type === "select" && options.includes(key)
							? SelectPill(h, options, key, false)
							: h.span.style({ fontSize: "13px" }).children(key),
						h.span
							.style({ color: "var(--text-3)", fontWeight: "400" })
							.children(` (${rows.length})`),
					),
				h.div.class(ui.columnBody(model.over === key)).children(rows.map(card)),
				h.div.style({ padding: "8px 4px" }).children(
					h.button
						.attr("type", "button")
						.class(ui.addCard)
						.on("click", BoardMessage.ClickedNewCard({ column: key }))
						.children("+ New"),
				),
			);
		};

		const columns = boardColumns(field, rows);
		if (!model.compact)
			return h.div.class(ui.board).children(columns.map(column));

		// packages/app's MobileBoard: the strip picks the group, its cards get
		// the full width; a card opens its record.
		const index = Math.min(model.group, columns.length - 1);
		const current = columns[index];
		if (current === undefined)
			return h.div.class("db-ruler-empty").children("No records yet.");
		const panelId = `board-${h.props.database.id}`;
		const count = current.rows.length;
		return h.div.class("db-ruler").children(
			strip(h, {
				label: field?.name ?? "Group",
				panelId,
				index,
				items: columns.map((c) => ({
					key: c.key,
					label: [c.key],
					count: c.rows.length,
				})),
				select: (index) => BoardMessage.SelectedGroup({ index }),
			}),
			h.div.class("db-strip-caption").children(
				h.span.children(
					`${field === null ? "" : `${field.name} `}${index + 1}/${columns.length}`,
				),
				h.span
					.class("right")
					.children(`${count} ${count === 1 ? "card" : "cards"}`),
				h.button
					.attr("type", "button")
					.class("db-strip-new")
					.on("click", BoardMessage.ClickedNewCard({ column: current.key }))
					.children("+ New"),
			),
			h.div.attr("id", panelId).children(
				count === 0 &&
					h.div.class("db-ruler-empty").children("Nothing in this group."),
				current.rows.map((row) =>
					h.button
						.key(row.record.id)
						.attr("type", "button")
						.class("db-board-card")
						.on(
							"click",
							BoardMessage.ClickedOpenRecord({ recordId: row.record.id }),
						)
						.children(
							h.span.class("t").children(row.record.title || "Untitled"),
							h.span.class("f").children(
								shown
									.filter((f) => {
										const v = row.values[f.name];
										return f.type === "checkbox" || Boolean(v);
									})
									.map((f) =>
										h.span
											.key(f.id)
											.class("p")
											.children(
												h.i.children(f.name),
												CellDisplay(
													h,
													f,
													row.values,
													contents.relationTitles,
													names,
												),
											),
									),
							),
						),
				),
			),
		);
	},
});

export const BoardView = BoardViewNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			MoveCard.layer,
			GoToRecordPage.layer,
			AddCard.layer,
			WorkspaceMembers.layer,
			WorkspacePages.layer,
		),
	),
);
