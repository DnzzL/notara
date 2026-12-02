import type { Row } from "./dbDomain.ts";

// the old front's db/CalendarView grid and lib/agenda.ts, free of the DOM.

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
] as const;

/** `YYYY-MM-DD` in local time. */
export const dayKey = (d: Date): string =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The 42 cells (6 weeks, Sunday first) of a month; `month` is 0-based. */
export const monthCells = (year: number, month: number): Date[] => {
	const start = new Date(year, month, 1);
	start.setDate(1 - start.getDay());
	return Array.from({ length: 42 }, (_, i) => {
		const d = new Date(start);
		d.setDate(start.getDate() + i);
		return d;
	});
};

/**
 * The day a stored date falls on. Values may be `YYYY-MM-DD` or a full ISO
 * timestamp: only the date prefix counts. Empty when there is none.
 */
export const dayOf = (row: Row, dateFieldName: string | null): string => {
	const raw = dateFieldName === null ? null : row.values[dateFieldName];
	return typeof raw === "string" ? raw.slice(0, 10) : "";
};

export type AgendaGroup = {
	/** `YYYY-MM-DD`, or null for the trailing bucket of undated records. */
	readonly day: string | null;
	readonly rows: ReadonlyArray<Row>;
};

/**
 * Records grouped by day for the narrow layout: dated groups in
 * chronological order, then one group of undated records. Within a day,
 * records keep the order they arrived in (the view's sort).
 */
export const buildAgenda = (
	rows: ReadonlyArray<Row>,
	dateFieldName: string | null,
): AgendaGroup[] => {
	const byDay = new Map<string, Row[]>();
	const undated: Row[] = [];
	for (const row of rows) {
		const day = dayOf(row, dateFieldName);
		if (day === "") undated.push(row);
		else byDay.set(day, [...(byDay.get(day) ?? []), row]);
	}
	const groups: AgendaGroup[] = [...byDay.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([day, dayRows]) => ({ day, rows: dayRows }));
	return undated.length > 0
		? [...groups, { day: null, rows: undated }]
		: groups;
};

const DAY_LABEL = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	day: "numeric",
	month: "short",
});

/** "Mon 10 Mar", parsed as local time so a date never lands on the day before. */
export const formatAgendaDay = (day: string): string => {
	const [y, m, d] = day.split("-").map(Number);
	return y && m && d ? DAY_LABEL.format(new Date(y, m - 1, d)) : day;
};
