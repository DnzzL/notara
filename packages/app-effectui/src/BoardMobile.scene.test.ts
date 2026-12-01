import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { it } from "@effect/vitest";
import { Effect } from "effect";
import { BoardMessage, BoardViewNoDeps } from "./BoardView.ts";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
	type ViewState,
} from "./DatabaseProvider.ts";
import type { DatabaseContents, Field, Row } from "./dbDomain.ts";
import { COMPACT } from "./dbStrip.ts";

const field = (
	id: string,
	name: string,
	type: string,
	options: ReadonlyArray<string> | null = null,
): Field => ({
	id,
	name,
	type,
	options,
	relationTargetDbId: null,
	formula: null,
	sortOrder: 0,
});
const stage = field("f-stage", "Stage", "select", ["Backlog", "Doing", "Done"]);
const points = field("f-pts", "Points", "number");
const shipped = field("f-ship", "Shipped", "checkbox");
const row = (id: string, title: string, values: Row["values"]): Row => ({
	record: { id, title, pageId: null },
	values,
});
const contents = (rows: ReadonlyArray<Row>): DatabaseContents => ({
	fields: [stage, points, shipped],
	rows,
	views: [],
	relationTitles: {},
	relationRecords: {},
});
const database = {
	id: "db1",
	pageId: "p1",
	name: "Sprint",
	titleLabel: "Name",
	titleHidden: false,
	sortOrder: 0,
	isDeleted: false,
	isFavorite: false,
};
const props = { workspaceId: "w1", database };
const state: ViewState = {
	viewId: null,
	viewType: "board",
	groupByFieldId: null,
	filters: [],
	sorts: [],
	boardHidden: [],
	openRecordId: null,
};
const phone = (rows: ReadonlyArray<Row>) =>
	HtmlScene.make(BoardViewNoDeps, props).pipe(
		Effect.map((scene) =>
			scene
				.shared(DatabaseProvider, state)
				.loaded("contents", contents(rows))
				.loaded("members", [])
				.loaded("pages", [])
				.mediaQuery(COMPACT, true),
		),
	);

const rows = [
	row("r1", "Importer", { Stage: "Backlog", Points: 8 }),
	row("r2", "Flaky test", { Stage: "Backlog" }),
	row("r3", "Board", { Stage: "Doing", Points: 5, Shipped: true }),
];

it.effect("a phone board with no card still shows its groups", () =>
	Effect.gen(function* () {
		(yield* phone([]))
			.expect(HtmlLocator.role("tab"))
			.toHaveCount(3)
			.expect(Locator.text("Stage 1/3"))
			.toExist()
			.expect(Locator.text("0 cards"))
			.toExist()
			.expect(Locator.text("Nothing in this group."))
			.toExist();
	}),
);

it.effect("the strip's arrows walk the groups", () =>
	Effect.gen(function* () {
		(yield* phone(rows))
			.expect(Locator.text("Stage 1/3"))
			.toExist()
			.fire(HtmlLocator.role("tablist"), "keydown", { key: "ArrowRight" })
			.expect(Locator.text("Stage 2/3"))
			.toExist()
			.expect(Locator.text("1 card"))
			.toExist()
			.fire(HtmlLocator.role("tablist"), "keydown", { key: "End" })
			.expect(HtmlLocator.role("tab", { name: "Done0" }))
			.toHaveAttribute("aria-selected", "true")
			.fire(HtmlLocator.role("tablist"), "keydown", { key: "Home" })
			.expect(Locator.text("Stage 1/3"))
			.toExist();
	}),
);

it.effect("a card leaves out empty properties, but keeps its checkboxes", () =>
	Effect.gen(function* () {
		(yield* phone(rows))
			// « Flaky test » has no Points: only « Importer » prints the label.
			.expect(Locator.text("Points", { exact: true }))
			.toHaveCount(1)
			// A checkbox keeps its label, as in packages/app, even unset.
			.expect(Locator.text("Shipped", { exact: true }))
			.toHaveCount(2);
	}),
);

it.effect("a card opens its record", () =>
	Effect.gen(function* () {
		(yield* phone(rows))
			.click(HtmlLocator.role("button", { name: /Importer/ }))
			.sent(
				DatabaseProvider,
				DatabaseProviderMessage.OpenedRecord({ recordId: "r1" }),
			);
	}),
);

it.effect("a new card opens its record on a phone", () =>
	Effect.gen(function* () {
		const story = yield* Story.make(BoardViewNoDeps, props);
		story
			.shared(DatabaseProvider, state)
			.loaded("contents", contents(rows))
			.loaded("members", [])
			.loaded("pages", [])
			.send(BoardMessage.ChangedCompact({ compact: true }))
			.send(BoardMessage.CreatedCard({ recordId: "r9" }))
			.sent(
				DatabaseProvider,
				DatabaseProviderMessage.OpenedRecord({ recordId: "r9" }),
			);
	}),
);
