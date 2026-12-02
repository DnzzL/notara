import { Router } from "@effect/ui";
import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { AppRoute } from "./routes.ts";
import {
	orderHits,
	SearchEvents,
	SearchMessage,
	SearchModalNoDeps,
} from "./SearchModal.ts";
import { workspaceScene, workspaceStory } from "./testWorkspace.ts";

const props = { workspaceId: "w1", slug: "acme" };
const hit = (
	type: "page" | "block",
	id: string,
	title: string,
	pageId: string,
) => ({
	type,
	id,
	title,
	content: `about ${title}`,
	pageId,
});
const page = (id: string, title: string) => ({
	id,
	title,
	icon: null,
	parentId: null,
	sortOrder: 0,
	isDeleted: false,
	isFavorite: false,
});
const pages = [page("p1", "Plan"), page("p2", "Roadmap")];
const hits = [
	hit("block", "b1", "Roadmap", "p2"),
	hit("page", "p1", "Plan", "p1"),
];

describe("orderHits", () => {
	it("puts pages before blocks", () => {
		assert.deepStrictEqual(
			orderHits(hits).map((h) => h.id),
			["p1", "b1"],
		);
	});
});

describe("SearchModal (Scene)", () => {
	it.effect("asks for a query when nothing was opened recently", () =>
		Effect.gen(function* () {
			const scene = (yield* workspaceScene(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true });
			scene.expect(Locator.text("Start typing to search...")).toExist();
		}),
	);

	it.effect("lists recent pages of this workspace before any typing", () =>
		Effect.gen(function* () {
			const scene = (yield* workspaceScene(SearchModalNoDeps, props))
				.loaded("recentIds", ["p2", "gone", "p1"])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true });
			scene
				.expect(Locator.text("Recent"))
				.toExist()
				.expect(Locator.attr("aria-selected", "true"))
				.toHaveText("📄RoadmapRecent page");
		}),
	);

	it.effect("shows hits pages first, the first one selected", () =>
		Effect.gen(function* () {
			const scene = (yield* workspaceScene(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true });
			scene
				.type(HtmlLocator.role("searchbox"), "pl")
				.loaded("hits", hits)
				.expect(Locator.attr("aria-selected", "true"))
				.toHaveText("📄Plan");
		}),
	);

	it.effect("says so when nothing matches", () =>
		Effect.gen(function* () {
			const scene = (yield* workspaceScene(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true });
			scene
				.type(HtmlLocator.role("searchbox"), "zzz")
				.loaded("hits", [])
				.expect(Locator.text("No results found"))
				.toExist();
		}),
	);
});

describe("SearchModal (Story)", () => {
	it.effect("opening focuses the input and sends no search", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect("arrows move the selection, bounded by the hits", () =>
		Effect.gen(function* () {
			const story = (yield* workspaceStory(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(SearchMessage.ChangedQuery({ value: "pl" }))
				.loaded("hits", hits);
			story.send(SearchMessage.PressedKey({ key: "ArrowDown" }));
			assert.strictEqual(story.model.selected, 1);
			story.send(SearchMessage.PressedKey({ key: "ArrowDown" }));
			assert.strictEqual(story.model.selected, 1);
			story.send(SearchMessage.PressedKey({ key: "ArrowUp" }));
			assert.strictEqual(story.model.selected, 0);
		}),
	);

	it.effect("Escape closes", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(SearchMessage.PressedKey({ key: "Escape" }))
				.emitted(SearchEvents.Closed());
		}),
	);

	it.effect("Enter on an empty query opens the latest recent page", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(SearchModalNoDeps, props))
				.loaded("recentIds", ["p2"])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(SearchMessage.PressedKey({ key: "Enter" }))
				.emitted(SearchEvents.Closed())
				.expectExact(
					Router.Push.make({
						route: AppRoute.Page({ params: { slug: "acme", pageId: "p2" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
		}),
	);

	it.effect("Enter opens the selected hit's page and closes", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(SearchModalNoDeps, props))
				.loaded("recentIds", [])
				.loaded("pages", pages)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(SearchMessage.ChangedQuery({ value: "pl" }))
				.loaded("hits", hits)
				.send(SearchMessage.PressedKey({ key: "Enter" }))
				.emitted(SearchEvents.Closed())
				.resolve(Router.Push, "navigated");
		}),
	);
});
