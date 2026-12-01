import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { afterEach, beforeEach, vi } from "vitest";
import {
	AddDayRecord,
	CalendarMessage,
	CalendarViewNoDeps,
} from "./CalendarView.ts";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
	type ViewState,
} from "./DatabaseProvider.ts";
import { buildAgenda, dayKey, monthCells } from "./dbCalendar.ts";
import type { DatabaseContents, Field, Row } from "./dbDomain.ts";
import { COMPACT } from "./dbStrip.ts";

const field = (id: string, name: string, type: string): Field => ({
	id,
	name,
	type,
	options: null,
	relationTargetDbId: null,
	formula: null,
	sortOrder: 0,
});
const due = field("f-due", "Due", "date");
const shipped = field("f-ship", "Shipped", "date");
const owner = field("f-owner", "Owner", "text");

const row = (id: string, title: string, values: Row["values"]): Row => ({
	record: { id, title, pageId: null },
	values,
});
// The view starts on the current month (`new Date()` in its init), so the
// clock is pinned: a test that reads the real day breaks on certain days.
const pinClock = (iso: string) => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date(iso));
};
const DEFAULT_NOW = "2026-12-01T12:00:00";
beforeEach(() => pinClock(DEFAULT_NOW));
afterEach(() => vi.useRealTimers());
const now = new Date(DEFAULT_NOW);
const today = dayKey(now);
// Mid-month: no neighbouring month's 6-week grid reaches the 15th.
const midMonth = (at: Date) =>
	dayKey(new Date(at.getFullYear(), at.getMonth(), 15));
const contents = (
	fields: ReadonlyArray<Field>,
	at: Date = now,
): DatabaseContents => ({
	fields,
	rows: [
		row("r1", "Write spec", { Due: midMonth(at), Owner: "Ada" }),
		row("r2", "Ship beta", {
			Due: `${dayKey(new Date(at.getFullYear(), at.getMonth() + 1, 15))}T09:00:00.000Z`,
		}),
		row("r3", "Someday", {}),
	],
	views: [],
	relationTitles: {},
	relationRecords: {},
});
const database = {
	id: "db1",
	pageId: "p1",
	name: "Tasks",
	titleLabel: "Name",
	titleHidden: false,
	sortOrder: 0,
	isDeleted: false,
	isFavorite: false,
};
const props = { workspaceId: "w1", database };
const state: ViewState = {
	viewId: null,
	viewType: "calendar",
	groupByFieldId: null,
	filters: [],
	sorts: [],
	boardHidden: [],
	openRecordId: null,
};
const calendar = (fields: ReadonlyArray<Field> = [due, owner], at?: Date) =>
	HtmlScene.make(CalendarViewNoDeps, props).pipe(
		Effect.map((scene) =>
			scene
				.shared(DatabaseProvider, state)
				.loaded("contents", contents(fields, at))
				.loaded("members", [])
				.loaded("pages", []),
		),
	);

describe("CalendarView", () => {
	// Month edges: year change, 31st -> shorter month, 1st, leap day.
	for (const iso of [
		"2026-12-01T12:00:00",
		"2026-12-31T23:30:00",
		"2026-01-31T12:00:00",
		"2026-03-01T00:30:00",
		"2026-03-31T12:00:00",
		"2028-02-29T12:00:00",
		"2028-03-01T12:00:00",
	]) {
		it.effect(
			`a record sits on its day; the next month holds the other (${iso.slice(0, 10)})`,
			() =>
				Effect.gen(function* () {
					pinClock(iso);
					(yield* calendar(undefined, new Date()))
						.expect(Locator.text("Sun", { exact: true }))
						.toExist()
						.expect(HtmlLocator.role("button", { name: "Write spec" }))
						.toExist()
						.expect(HtmlLocator.role("button", { name: "Ship beta" }))
						.toBeAbsent()
						.click(HtmlLocator.role("button", { name: "Next month" }))
						// An ISO timestamp counts by its date prefix.
						.expect(HtmlLocator.role("button", { name: "Ship beta" }))
						.toExist()
						.expect(HtmlLocator.role("button", { name: "Write spec" }))
						.toBeAbsent()
						.click(HtmlLocator.role("button", { name: "Previous month" }))
						.click(HtmlLocator.role("button", { name: "Previous month" }))
						.expect(HtmlLocator.role("button", { name: "Write spec" }))
						.toBeAbsent()
						.expect(HtmlLocator.role("button", { name: "Ship beta" }))
						.toBeAbsent();
				}),
		);
	}

	it.effect(
		"a record on the 1st also shows as a chip on last month's trailing day",
		() =>
			Effect.gen(function* () {
				pinClock("2026-12-01T12:00:00");
				const scene = yield* HtmlScene.make(CalendarViewNoDeps, props);
				scene
					.shared(DatabaseProvider, state)
					.loaded("contents", {
						...contents([due, owner]),
						rows: [row("r4", "First of month", { Due: "2026-12-01" })],
					})
					.loaded("members", [])
					.loaded("pages", [])
					.expect(HtmlLocator.role("button", { name: "First of month" }))
					.toExist()
					.click(HtmlLocator.role("button", { name: "Previous month" }))
					// November's grid ends on 2026-12-12: the chip stays.
					.expect(HtmlLocator.role("button", { name: "First of month" }))
					.toExist();
			}),
	);

	it.effect("without a date field it says so", () =>
		Effect.gen(function* () {
			(yield* calendar([owner]))
				.expect(Locator.text("Add a Date field to use the calendar view."))
				.toExist();
		}),
	);

	it.effect("the date field picker switches the field", () =>
		Effect.gen(function* () {
			(yield* calendar([due, shipped, owner]))
				.expect(HtmlLocator.label("Date field"))
				.toExist()
				.change(HtmlLocator.label("Date field"), { value: "f-ship" })
				// Nothing has a Shipped date.
				.expect(HtmlLocator.role("button", { name: "Write spec" }))
				.toBeAbsent();
		}),
	);

	it.effect("a chip opens its record", () =>
		Effect.gen(function* () {
			(yield* calendar())
				.click(HtmlLocator.role("button", { name: "Write spec" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId: "r1" }),
				);
		}),
	);

	it.effect("the toolbar's Table tab leaves the calendar", () =>
		Effect.gen(function* () {
			(yield* calendar())
				.click(HtmlLocator.role("tab", { name: "Table" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.PickedViewType({ viewType: "table" }),
				);
		}),
	);

	it.effect("+ on a day asks for a title, then creates the dated record", () =>
		Effect.gen(function* () {
			const story = yield* Story.make(CalendarViewNoDeps, props);
			story
				.shared(DatabaseProvider, state)
				.loaded("contents", contents([due, owner]))
				.loaded("members", [])
				.loaded("pages", [])
				.send(CalendarMessage.ClickedAddDay({ day: today }))
				.send(CalendarMessage.ChangedTitle({ value: "  Review  " }))
				.send(CalendarMessage.SubmittedAdd())
				.expectExact(
					AddDayRecord.make({
						workspaceId: "w1",
						databaseId: "db1",
						initial: { fieldId: "f-due", value: today },
						title: "Review",
					}),
				)
				.resolve(
					AddDayRecord,
					CalendarMessage.CreatedRecord({ recordId: "r9" }),
				);
		}),
	);

	it.effect("the dialog's Create is disabled until there is a title", () =>
		Effect.gen(function* () {
			(yield* calendar())
				.click(HtmlLocator.role("button", { name: `Add record on ${today}` }))
				.expect(HtmlLocator.role("button", { name: "Create" }))
				.toHaveAttribute("disabled", "");
		}),
	);

	it.effect("on a phone: an agenda by day, undated last", () =>
		Effect.gen(function* () {
			(yield* calendar())
				.mediaQuery(COMPACT, true)
				.expect(Locator.text("agenda"))
				.toExist()
				.expect(Locator.text("3 records"))
				.toExist()
				.expect(Locator.text("No date"))
				.toExist()
				.expect(HtmlLocator.role("button", { name: "Next month" }))
				.toBeAbsent()
				// The first non-date property shows beside the title.
				.expect(Locator.text("Ada"))
				.toExist()
				.click(HtmlLocator.role("button", { name: /Someday/ }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId: "r3" }),
				);
		}),
	);

	it.effect("on a phone: + New creates an untitled record and opens it", () =>
		Effect.gen(function* () {
			const story = yield* Story.make(CalendarViewNoDeps, props);
			story
				.shared(DatabaseProvider, state)
				.loaded("contents", contents([due, owner]))
				.loaded("members", [])
				.loaded("pages", [])
				.send(CalendarMessage.ChangedCompact({ compact: true }))
				.send(CalendarMessage.ClickedNew())
				.expectExact(
					AddDayRecord.make({
						workspaceId: "w1",
						databaseId: "db1",
						initial: null,
						title: "",
					}),
				)
				.resolve(
					AddDayRecord,
					CalendarMessage.CreatedRecord({ recordId: "r9" }),
				)
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId: "r9" }),
				);
		}),
	);
});

describe("calendar helpers", () => {
	it("a month is 42 cells from the Sunday on or before the 1st", () => {
		const cells = monthCells(2026, 10); // November 2026 starts on a Sunday
		assert.strictEqual(cells.length, 42);
		assert.strictEqual(dayKey(cells[0] as Date), "2026-11-01");
		assert.strictEqual(dayKey(cells[41] as Date), "2026-12-12");
		assert.strictEqual(dayKey(monthCells(2026, 11)[0] as Date), "2026-11-29");
	});

	it("every month's grid is 42 distinct consecutive days holding the whole month", () => {
		for (let year = 2026; year <= 2029; year++) {
			for (let month = 0; month < 12; month++) {
				const cells = monthCells(year, month);
				const keys = cells.map(dayKey);
				assert.strictEqual(new Set(keys).size, 42);
				assert.strictEqual((cells[0] as Date).getDay(), 0);
				const last = new Date(year, month + 1, 0).getDate();
				for (const d of [1, last]) {
					assert.include(keys, dayKey(new Date(year, month, d)));
				}
				cells.forEach((c, i) => {
					if (i > 0)
						assert.strictEqual(
							c.getTime() > (cells[i - 1] as Date).getTime(),
							true,
						);
				});
			}
		}
	});

	it("the agenda is chronological, undated last, ties keep their order", () => {
		const rows = [
			row("a", "A", { Due: "2026-03-02" }),
			row("b", "B", {}),
			row("c", "C", { Due: "2026-03-01T10:00:00Z" }),
			row("d", "D", { Due: "2026-03-02" }),
		];
		const groups = buildAgenda(rows, "Due");
		assert.deepStrictEqual(
			groups.map((g) => [g.day, g.rows.map((r) => r.record.id)]),
			[
				["2026-03-01", ["c"]],
				["2026-03-02", ["a", "d"]],
				[null, ["b"]],
			],
		);
	});
});
