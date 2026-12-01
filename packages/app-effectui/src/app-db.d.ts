// Types for the framework-free database helpers of packages/app reused as-is
// (imported at runtime through the "#…" aliases in package.json). Same trick
// as app-editor.d.ts: declarations, not imports, so packages/app code is not
// type-checked under this package's tsconfig.
type FieldLike = {
	readonly id: string;
	readonly name: string;
	readonly type: string;
};
type RowLike = { readonly values: { readonly [name: string]: unknown } };

declare module "#filter-engine" {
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
	export interface Sort {
		fieldId: string;
		direction: "asc" | "desc";
	}
	export const OPERATOR_LABELS: Record<FilterOperator, string>;
	export function operatorsForFieldType(type: string): FilterOperator[];
	export function applyFiltersAndSorts<R extends RowLike>(
		records: ReadonlyArray<R>,
		fields: ReadonlyArray<FieldLike>,
		filters: ReadonlyArray<Filter>,
		sorts: ReadonlyArray<Sort>,
	): R[];
}

declare module "#view-config" {
	import type { Filter, Sort } from "#filter-engine";
	export interface ViewConfig {
		filters: Filter[];
		sorts: Sort[];
		boardHidden: string[];
	}
	export function parseViewConfig(
		config: string | null | undefined,
	): ViewConfig;
	export function serializeViewConfig(config: ViewConfig): string;
	export function isDirty(
		saved: string | null | undefined,
		working: ViewConfig,
	): boolean;
}

declare module "#aggregate" {
	export type AggType =
		| "none"
		| "count"
		| "filled"
		| "empty"
		| "sum"
		| "avg"
		| "min"
		| "max";
	export const AGG_LABEL: Record<AggType, string>;
	export const supportsNumericAggregation: (type: string) => boolean;
	export function aggregate(
		rows: ReadonlyArray<{
			readonly record: { readonly title?: string };
			readonly values: { readonly [name: string]: unknown };
		}>,
		field: { name: string; type: string; formula?: string | null },
		agg: AggType,
		isTitle?: boolean,
	): number | null;
}

declare module "#formula" {
	export function tryEvaluate(
		formula: string | null,
		values: { readonly [name: string]: unknown },
	):
		| { ok: true; value: number | string | boolean | null }
		| { ok: false; error: string };
}

declare module "#multi-select" {
	export function splitMultiSelect(values: string[]): {
		shown: string[];
		hidden: string[];
	};
}
