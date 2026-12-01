import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import type { DatabaseContents } from "./dbDomain.ts";
import {
	ViewReferenceBlockNoDeps,
	ViewReferenceEvents,
	ViewReferenceMessage,
} from "./ViewReferenceBlock.ts";

const status = {
	id: "f-status",
	name: "Status",
	type: "select",
	options: ["Todo", "Done"],
	relationTargetDbId: null,
	formula: null,
	sortOrder: 0,
};
const view = (id: string, type: "table" | "board", config = "{}") => ({
	id,
	name: id,
	type,
	groupByFieldId: "f-status",
	config,
	isDefault: false,
});
const contents: DatabaseContents = {
	fields: [status],
	rows: [
		{
			record: { id: "r1", title: "Ship", pageId: null },
			values: { Status: "Done" },
		},
		{
			record: { id: "r2", title: "Plan", pageId: null },
			values: { Status: "Todo" },
		},
		{
			record: { id: "r3", title: "Test", pageId: null },
			values: { Status: "Todo" },
		},
	],
	views: [
		view("board", "board"),
		view(
			"todo",
			"table",
			JSON.stringify({
				filters: [{ fieldId: "f-status", operator: "is", value: "Todo" }],
			}),
		),
	],
	relationTitles: {},
	relationRecords: {},
};
const ref = (viewId: string) => JSON.stringify({ databaseId: "db1", viewId });

describe("ViewReferenceBlock", () => {
	it.effect("a saved board view shows its groups, read-only", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(ViewReferenceBlockNoDeps, {
				workspaceId: "w1",
				content: ref("board"),
			}))
				.loaded("contents", contents)
				.expect(Locator.text("Done"))
				.toExist()
				.expect(Locator.text("Todo"))
				.toExist()
				.expect(Locator.text("Plan"))
				.toExist()
				.expect(HtmlLocator.role("button"))
				.toHaveCount(0);
		}),
	);

	it.effect("a saved table view applies its own filter", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(ViewReferenceBlockNoDeps, {
				workspaceId: "w1",
				content: ref("todo"),
			}))
				.loaded("contents", contents)
				// The header row and the two Todo rows.
				.expect(HtmlLocator.role("row"))
				.toHaveCount(3);
		}),
	);

	it.effect(
		"the picker of a new block writes the chosen database and view",
		() =>
			Effect.gen(function* () {
				(yield* Story.make(ViewReferenceBlockNoDeps, {
					workspaceId: "w1",
					content: "",
				}))
					.loaded("databases", [
						{
							id: "db1",
							pageId: "p1",
							name: "Tasks",
							titleLabel: "Name",
							titleHidden: false,
							sortOrder: 0,
							isDeleted: false,
						},
					])
					.send(ViewReferenceMessage.ClickedInsert())
					.expectNone()
					.send(ViewReferenceMessage.ChangedDatabase({ value: "db1" }))
					.loaded("contents", contents)
					.send(ViewReferenceMessage.ChangedView({ value: "board" }))
					.send(ViewReferenceMessage.ClickedInsert())
					.emitted(ViewReferenceEvents.Changed({ content: ref("board") }));
			}),
	);
});
