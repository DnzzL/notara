import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { FilterSchema, SavedView, SortSchema, ViewType } from "./dbDomain.ts";
import { parseViewConfig } from "./lib/viewConfig.ts";

// ── Shared view state ────────────────────────────────────────────────────────

/** What the table, the board and the toolbar of one database agree on. */
export const ViewState = Schema.Struct({
	/** The saved view it started from; null once the user leaves it. */
	viewId: Schema.NullOr(Schema.String),
	viewType: ViewType,
	groupByFieldId: Schema.NullOr(Schema.String),
	filters: Schema.Array(FilterSchema),
	sorts: Schema.Array(SortSchema),
	/** Properties the board's cards leave out, by field id. */
	boardHidden: Schema.Array(Schema.String),
	/** The record shown in the record panel, if any. */
	openRecordId: Schema.NullOr(Schema.String),
});
export type ViewState = typeof ViewState.Type;

export const viewStateOf = (view: SavedView | null): ViewState => {
	const config = parseViewConfig(view?.config);
	return {
		viewId: view?.id ?? null,
		viewType: view?.type ?? "table",
		groupByFieldId: view?.groupByFieldId ?? null,
		filters: config.filters,
		sorts: config.sorts,
		boardHidden: config.boardHidden,
		openRecordId: null,
	};
};

export const DatabaseProviderMessage = UiSchema.TaggedEnum({
	PickedView: { view: Schema.NullOr(SavedView) },
	PickedViewType: { viewType: ViewType },
	PickedGroupBy: { fieldId: Schema.NullOr(Schema.String) },
	AddedFilter: { filter: FilterSchema },
	ChangedFilter: { index: Schema.Number, filter: FilterSchema },
	RemovedFilter: { index: Schema.Number },
	AddedSort: { sort: SortSchema },
	ChangedSort: { index: Schema.Number, sort: SortSchema },
	RemovedSort: { index: Schema.Number },
	ToggledField: { fieldId: Schema.String },
	OpenedRecord: { recordId: Schema.String },
	ClosedRecord: {},
});

const replaceAt = <A>(items: ReadonlyArray<A>, index: number, item: A) =>
	items.map((x, i) => (i === index ? item : x));
const removeAt = <A>(items: ReadonlyArray<A>, index: number) =>
	items.filter((_, i) => i !== index);

/**
 * Owner of one database's view state. Filters, sorts, group-by and hidden
 * fields are working state: they start from the saved view and reach the
 * server only when the toolbar saves them. PickedView switches views and,
 * picked again, resets to what was saved.
 */
export const DatabaseProvider = Html.component({
	name: "DatabaseProvider",
	props: Schema.Struct({
		initialView: Schema.optional(Schema.NullOr(SavedView)),
	}),
	model: ViewState,
	message: DatabaseProviderMessage,
	shares: {
		value: ({ model }) => model,
		schema: ViewState,
		receives: [
			"PickedView",
			"PickedViewType",
			"PickedGroupBy",
			"AddedFilter",
			"ChangedFilter",
			"RemovedFilter",
			"AddedSort",
			"ChangedSort",
			"RemovedSort",
			"ToggledField",
			"OpenedRecord",
			"ClosedRecord",
		],
	},
	restore: false,
}).make({
	init: ($) => viewStateOf($.props.initialView ?? null),
	update: ($, message) =>
		DatabaseProviderMessage.match(message, {
			PickedView: ({ view }) => viewStateOf(view),
			// Leaving the saved view's type leaves the saved view ("All").
			PickedViewType: ({ viewType }) => $.evolve({ viewType, viewId: null }),
			PickedGroupBy: ({ fieldId }) => $.evolve({ groupByFieldId: fieldId }),
			AddedFilter: ({ filter }) =>
				$.evolve({ filters: (fs) => [...fs, filter] }),
			ChangedFilter: ({ index, filter }) =>
				$.evolve({ filters: (fs) => replaceAt(fs, index, filter) }),
			RemovedFilter: ({ index }) =>
				$.evolve({ filters: (fs) => removeAt(fs, index) }),
			AddedSort: ({ sort }) => $.evolve({ sorts: (ss) => [...ss, sort] }),
			ChangedSort: ({ index, sort }) =>
				$.evolve({ sorts: (ss) => replaceAt(ss, index, sort) }),
			RemovedSort: ({ index }) =>
				$.evolve({ sorts: (ss) => removeAt(ss, index) }),
			ToggledField: ({ fieldId }) =>
				$.evolve({
					boardHidden: (ids) =>
						ids.includes(fieldId)
							? ids.filter((id) => id !== fieldId)
							: [...ids, fieldId],
				}),
			OpenedRecord: ({ recordId }) => $.evolve({ openRecordId: recordId }),
			ClosedRecord: () => $.evolve({ openRecordId: null }),
		}),
	parts: (_, model) => ({
		viewType: model.viewType,
		openRecordId: model.openRecordId,
	}),
});
