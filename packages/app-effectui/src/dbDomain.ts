import { Query } from "@effect/ui";
import { fieldTypeSpec } from "@notara/shared";
import { Schema } from "effect";
import { applyFiltersAndSorts, type Filter, type Sort } from "#filter-engine";

// Only the fields the database views read. Own schemas, as in domain.ts: the
// Effect 4.0.0 classes of @notara/shared must not meet Effect UI's runtime.
export const DatabasesTag = Query.Tag("databases");
export const RecordsTag = Query.Tag("records");

export const DatabaseSummary = Schema.Struct({
	id: Schema.String,
	pageId: Schema.String,
	name: Schema.String,
	titleLabel: Schema.String,
	titleHidden: Schema.Boolean,
	sortOrder: Schema.Number,
	isDeleted: Schema.Boolean,
});
export type DatabaseSummary = typeof DatabaseSummary.Type;

export const Field = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	type: Schema.String,
	options: Schema.NullOr(Schema.Array(Schema.String)),
	relationTargetDbId: Schema.NullOr(Schema.String),
	formula: Schema.NullOr(Schema.String),
	sortOrder: Schema.Number,
});
export type Field = typeof Field.Type;

/** Values are keyed by field name and already decoded by the server. */
export const Row = Schema.Struct({
	record: Schema.Struct({
		id: Schema.String,
		title: Schema.String,
		pageId: Schema.NullOr(Schema.String),
	}),
	values: Schema.Record(Schema.String, Schema.Unknown),
});
export type Row = typeof Row.Type;

export const ViewType = Schema.Literals(["table", "board", "calendar"]);
export type ViewType = typeof ViewType.Type;

export const SavedView = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	type: ViewType,
	groupByFieldId: Schema.NullOr(Schema.String),
	config: Schema.String,
	isDefault: Schema.Boolean,
});
export type SavedView = typeof SavedView.Type;

/** A view to save: the working state under a name. */
export const NewView = Schema.Struct({
	name: Schema.String,
	type: ViewType,
	groupByFieldId: Schema.NullOr(Schema.String),
	config: Schema.String,
});
export type NewView = typeof NewView.Type;

/** A change to a saved view: only the keys given are written. */
export const ViewPatch = Schema.Struct({
	name: Schema.optional(Schema.String),
	type: Schema.optional(ViewType),
	groupByFieldId: Schema.optional(Schema.NullOr(Schema.String)),
	config: Schema.optional(Schema.String),
	isDefault: Schema.optional(Schema.Boolean),
});
export type ViewPatch = typeof ViewPatch.Type;

/** A record a relation cell may point at. */
export const RelatedRecord = Schema.Struct({
	id: Schema.String,
	title: Schema.String,
});
export type RelatedRecord = typeof RelatedRecord.Type;

export const DatabaseContents = Schema.Struct({
	fields: Schema.Array(Field),
	rows: Schema.Array(Row),
	views: Schema.Array(SavedView),
	/** Title of every record a relation cell may point at, by record id. */
	relationTitles: Schema.Record(Schema.String, Schema.String),
	/** The records each relation field picks from, by target database id. */
	relationRecords: Schema.Record(Schema.String, Schema.Array(RelatedRecord)),
});
export type DatabaseContents = typeof DatabaseContents.Type;

/** A property to create: what the "+" popover collects. */
export const NewField = Schema.Struct({
	name: Schema.String,
	type: Schema.String,
	options: Schema.NullOr(Schema.Array(Schema.String)),
	relationTargetDbId: Schema.NullOr(Schema.String),
	formula: Schema.NullOr(Schema.String),
});
export type NewField = typeof NewField.Type;

/** A change to a property: only the keys given are written. */
export const FieldPatch = Schema.Struct({
	name: Schema.optional(Schema.String),
	type: Schema.optional(Schema.String),
	options: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
	formula: Schema.optional(Schema.NullOr(Schema.String)),
});
export type FieldPatch = typeof FieldPatch.Type;

export const FilterSchema = Schema.Struct({
	fieldId: Schema.String,
	operator: Schema.Literals([
		"contains",
		"does_not_contain",
		"is",
		"is_not",
		"is_empty",
		"is_not_empty",
		"gt",
		"lt",
		"gte",
		"lte",
		"before",
		"after",
	]),
	value: Schema.String,
});
export const SortSchema = Schema.Struct({
	fieldId: Schema.String,
	direction: Schema.Literals(["asc", "desc"]),
});

/** The rows a view shows: the shared filter and sort engine of packages/app. */
export const visibleRows = (
	contents: DatabaseContents,
	filters: ReadonlyArray<Filter>,
	sorts: ReadonlyArray<Sort>,
): ReadonlyArray<Row> =>
	applyFiltersAndSorts(contents.rows, contents.fields, filters, sorts);

/** Values of a list cell (multiSelect, relation, people, page). */
export const listValue = (value: unknown): ReadonlyArray<string> =>
	Array.isArray(value)
		? value.map(String)
		: typeof value === "string" && value !== ""
			? [value]
			: [];

/** The board's grouping field: the chosen one, else the first select. */
export const groupField = (
	fields: ReadonlyArray<Field>,
	groupByFieldId: string | null,
): Field | null =>
	fields.find((f) => f.id === groupByFieldId) ??
	fields.find((f) => f.type === "select") ??
	null;

export const UNGROUPED = "All";
export const NO_VALUE = "Untitled";

const groupKey = (field: Field, row: Row): string => {
	const raw = row.values[field.name];
	if (field.type === "multiSelect") {
		const values = listValue(raw);
		return values.length > 0 ? values.join(", ") : NO_VALUE;
	}
	return raw === undefined || raw === null || raw === ""
		? NO_VALUE
		: String(raw);
};

/**
 * Board columns, as packages/app's BoardView builds them: the field's options
 * in their order, every other value met after them, empty options included.
 */
export const boardColumns = (
	field: Field | null,
	rows: ReadonlyArray<Row>,
): ReadonlyArray<{
	readonly key: string;
	readonly rows: ReadonlyArray<Row>;
}> => {
	if (field === null) return [{ key: UNGROUPED, rows }];
	const groups = new Map<string, Array<Row>>();
	for (const row of rows) {
		const key = groupKey(field, row);
		groups.set(key, [...(groups.get(key) ?? []), row]);
	}
	const options = field.options ?? [];
	for (const option of options) if (!groups.has(option)) groups.set(option, []);
	const rank = (key: string) => {
		const i = options.indexOf(key);
		return i === -1 ? options.length : i;
	};
	return [...groups.keys()]
		.toSorted((a, b) => rank(a) - rank(b))
		.map((key) => ({ key, rows: groups.get(key) ?? [] }));
};

/** Glyph and default width of a field type: the registry packages/app reads. */
export const fieldGlyph = (type: string): string => fieldTypeSpec(type).icon;
export const fieldWidth = (type: string): number =>
	fieldTypeSpec(type).defaultWidth;
