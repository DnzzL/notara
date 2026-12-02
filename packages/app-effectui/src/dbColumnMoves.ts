import { DatabaseProviderMessage, type ViewState } from "./DatabaseProvider.ts";

/** The old front's header click: none → ascending → descending → none. */
export const cycleSort = (
	sorts: ViewState["sorts"],
	fieldId: string,
	shift: boolean,
): ReadonlyArray<typeof DatabaseProviderMessage.Type> => {
	const index = sorts.findIndex((s) => s.fieldId === fieldId);
	const existing = sorts[index];
	if (existing !== undefined)
		return existing.direction === "asc"
			? [
					DatabaseProviderMessage.ChangedSort({
						index,
						sort: { ...existing, direction: "desc" },
					}),
				]
			: [DatabaseProviderMessage.RemovedSort({ index })];
	// Without Shift the column's sort replaces the others.
	const cleared = shift
		? []
		: sorts
				.map((_, i) => DatabaseProviderMessage.RemovedSort({ index: i }))
				.reverse();
	return [
		...cleared,
		DatabaseProviderMessage.AddedSort({ sort: { fieldId, direction: "asc" } }),
	];
};

/** OptionsEditor's drop: `option` moves in front of `before`. */
export const moveBefore = (
	options: ReadonlyArray<string>,
	option: string,
	before: string,
): ReadonlyArray<string> => {
	if (option === before || !options.includes(before)) return options;
	const rest = options.filter((o) => o !== option);
	const at = rest.indexOf(before);
	return [...rest.slice(0, at), option, ...rest.slice(at)];
};

/** The old front's drag end: `column` takes the place of `over`, the others shift. */
export const moveColumn = (
	order: ReadonlyArray<string>,
	column: string,
	over: string,
): ReadonlyArray<string> => {
	const from = order.indexOf(column);
	const to = order.indexOf(over);
	if (from < 0 || to < 0 || from === to) return order;
	const next = order.filter((id) => id !== column);
	return [...next.slice(0, to), column, ...next.slice(to)];
};
