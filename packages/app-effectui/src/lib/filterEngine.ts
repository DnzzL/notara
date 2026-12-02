import { type DatabaseRecord, fieldTypeSpec } from "@notara/shared";

export type FilterOperator =
	| "contains"
	| "does_not_contain"
	| "is"
	| "is_not"
	| "is_empty"
	| "is_not_empty"
	| "gt"
	| "lt"
	| "gte"
	| "lte"
	| "before"
	| "after";

export interface Filter {
	fieldId: string;
	operator: FilterOperator;
	value: string;
}

export const OPERATOR_LABELS: Record<FilterOperator, string> = {
	contains: "Contains",
	does_not_contain: "Does not contain",
	is: "Is",
	is_not: "Is not",
	is_empty: "Is empty",
	is_not_empty: "Is not empty",
	gt: ">",
	lt: "<",
	gte: "≥",
	lte: "≤",
	before: "Before",
	after: "After",
};

/**
 * Operators offered for a field type — drives the smart filter UI.
 *
 * The list lives in the field-type registry, beside the decode and compare that
 * have to agree with it. This used to be its own switch, which is how the
 * reference block's private engine came to understand a different set entirely.
 */
export function operatorsForFieldType(type: string): FilterOperator[] {
	return [...fieldTypeSpec(type).operators] as FilterOperator[];
}

export interface Sort {
	fieldId: string;
	direction: "asc" | "desc";
}

/** What the engine reads of a row: its values by field name. */
type RowValues = { readonly values: { readonly [name: string]: unknown } };

/** What the engine reads of a field. */
type FieldInfo = {
	readonly id: string;
	readonly name: string;
	readonly type: string;
};

export type RecordWithValues = {
	record: DatabaseRecord;
	values: Record<string, unknown>;
};

export function applyFilters<R extends RowValues>(
	records: ReadonlyArray<R>,
	fields: ReadonlyArray<FieldInfo>,
	filters: ReadonlyArray<Filter>,
): ReadonlyArray<R> {
	if (filters.length === 0) return records;
	return records.filter((row) =>
		filters.every((filter) => {
			const field = fields.find((f) => f.id === filter.fieldId);
			if (!field) return true;
			const val = row.values[field.name];
			const fv = filter.value.toLowerCase();
			switch (filter.operator) {
				case "contains":
					return String(val ?? "")
						.toLowerCase()
						.includes(fv);
				case "does_not_contain":
					return !String(val ?? "")
						.toLowerCase()
						.includes(fv);
				case "is":
					return String(val ?? "").toLowerCase() === fv;
				case "is_not":
					return String(val ?? "").toLowerCase() !== fv;
				case "is_empty":
					return !val || val === "" || val === "[]" || val === "null";
				case "is_not_empty":
					return Boolean(val) && val !== "" && val !== "[]" && val !== "null";
				case "gt":
					return Number(val) > Number(filter.value);
				case "lt":
					return Number(val) < Number(filter.value);
				case "gte":
					return Number(val) >= Number(filter.value);
				case "lte":
					return Number(val) <= Number(filter.value);
				case "before":
					return (
						val != null &&
						val !== "" &&
						new Date(String(val)) < new Date(filter.value)
					);
				case "after":
					return (
						val != null &&
						val !== "" &&
						new Date(String(val)) > new Date(filter.value)
					);
				default:
					return true;
			}
		}),
	);
}

export function applySorts<R extends RowValues>(
	records: ReadonlyArray<R>,
	fields: ReadonlyArray<FieldInfo>,
	sorts: ReadonlyArray<Sort>,
): ReadonlyArray<R> {
	if (sorts.length === 0) return records;
	const result = [...records];
	// Apply sorts from last to first so the first sort has highest precedence.
	for (let i = sorts.length - 1; i >= 0; i--) {
		const sort = sorts[i];
		const field = fields.find((f) => f.id === sort.fieldId);
		if (!field) continue;
		// Comparison is the field type's business: only `number` used to be
		// special-cased here, so dates sorted as text and checkboxes by alphabet.
		const compare = fieldTypeSpec(field.type).compare;
		result.sort((a, b) => {
			const cmp = compare(
				String(a.values[field.name] ?? ""),
				String(b.values[field.name] ?? ""),
			);
			return sort.direction === "desc" ? -cmp : cmp;
		});
	}
	return result;
}

export function applyFiltersAndSorts<R extends RowValues>(
	records: ReadonlyArray<R>,
	fields: ReadonlyArray<FieldInfo>,
	filters: ReadonlyArray<Filter>,
	sorts: ReadonlyArray<Sort>,
): ReadonlyArray<R> {
	return applySorts(applyFilters(records, fields, filters), fields, sorts);
}
