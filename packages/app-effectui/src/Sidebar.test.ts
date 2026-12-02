import { Router } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { EmojiPicker, EmojiPickerEvents, searchEmoji } from "./EmojiPicker.ts";
import { AppRoute } from "./routes.ts";
import { ChromeEvents, ShellChrome } from "./ShellChrome.ts";
import {
	CreatePage,
	DeletePage,
	PlacePage,
	placement,
	SidebarEvents,
	SidebarMessage,
	SidebarNoDeps,
	UpdatePage,
	zoneAt,
} from "./Sidebar.ts";
import {
	TemplatePickerEvents,
	TemplatePickerMessage,
	TemplatePickerNoDeps,
} from "./TemplatePicker.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import { testWorkspace } from "./testWorkspace.ts";
import { BarEvents, WorkspaceBar } from "./WorkspaceBar.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const page = (
	id: string,
	title: string,
	parentId: string | null,
	sortOrder: number,
	extra: { isFavorite?: boolean; isDeleted?: boolean } = {},
) => ({
	id,
	title,
	icon: null,
	parentId,
	sortOrder,
	isDeleted: extra.isDeleted ?? false,
	isFavorite: extra.isFavorite ?? false,
});

// a ─ a1 ─ a1x
//   └ a2
// b (favorite)
// c
const pages = [
	page("a", "Alpha", null, 0),
	page("a1", "Alpha one", "a", 0),
	page("a1x", "Deep", "a1", 0),
	page("a2", "Alpha two", "a", 1),
	page("b", "Beta", null, 1, { isFavorite: true }),
	page("c", "Gamma", null, 2),
	page("gone", "Trashed", null, 3, { isDeleted: true }),
];

const studio = testWorkspace({ name: "Studio", slug: "studio" });
const props = { workspaceId: "w1", pageId: "a1", drawerOpen: false };

describe("placement", () => {
	it("a drop inside a page puts the dragged page last among its children", () => {
		assert.deepStrictEqual(placement(pages, "c", "a", "nest"), {
			id: "c",
			fromParentId: null,
			parentId: "a",
			order: ["a1", "a2", "c"],
		});
	});

	it("a drop before or after a page places it beside it", () => {
		assert.deepStrictEqual(placement(pages, "c", "a", "before")?.order, [
			"c",
			"a",
			"b",
		]);
		assert.deepStrictEqual(placement(pages, "a2", "b", "after"), {
			id: "a2",
			fromParentId: "a",
			parentId: null,
			order: ["a", "b", "a2", "c"],
		});
	});

	it("a page never lands inside itself or its descendants", () => {
		assert.strictEqual(placement(pages, "a", "a1x", "nest"), null);
		assert.strictEqual(placement(pages, "a", "a", "after"), null);
	});

	it("zones: top 30% before, bottom 30% after, middle inside", () => {
		assert.strictEqual(zoneAt(2, 28), "before");
		assert.strictEqual(zoneAt(14, 28), "nest");
		assert.strictEqual(zoneAt(26, 28), "after");
	});
});

describe("Sidebar (Scene)", () => {
	const loaded = () =>
		HtmlScene.make(SidebarNoDeps, props).pipe(
			Effect.map((s) =>
				s
					.shared(WorkspaceContext, studio)
					.loaded("pages", pages)
					.loaded("locked", ["c"]),
			),
		);

	it.effect("shows the tree, the current page selected, favorites first", () =>
		Effect.gen(function* () {
			(yield* loaded())
				.expect(Locator.attr("aria-current", "page"))
				.toHaveText("Alpha one")
				.expect(HtmlLocator.role("treeitem"))
				.toHaveCount(6)
				.expect(Locator.text("Favorites"))
				.toExist()
				.expect(HtmlLocator.label("Restricted"))
				.toHaveCount(1)
				.expect(Locator.text("Trashed"))
				.toBeAbsent();
		}),
	);

	it.effect("a failed load says which call failed and why", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SidebarNoDeps, props);
			scene
				.shared(WorkspaceContext, studio)
				.loaded("locked", [])
				.loadFailed("pages", "listPages: Missing X-Workspace-Id header")
				.expect(HtmlLocator.role("alert"))
				.toHaveText("Could not load pages")
				.expect(
					HtmlLocator.label(
						"Could not load pages (listPages: Missing X-Workspace-Id header)",
					),
				)
				.toExist();
		}),
	);

	it.effect("keeps its landmarks: the page navigation and its tree", () =>
		Effect.gen(function* () {
			(yield* loaded())
				.expect(HtmlLocator.role("navigation", { name: "Pages" }))
				.toExist()
				.expect(HtmlLocator.role("tree", { name: "Pages" }))
				.toExist();
		}),
	);

	it.effect("the filter keeps matching pages only", () =>
		Effect.gen(function* () {
			(yield* loaded())
				.childEmit(ShellChrome, ChromeEvents.FilteredPages({ value: "gam" }))
				.expect(HtmlLocator.role("treeitem"))
				.toHaveCount(1);
		}),
	);

	it.effect("the filter keeps the ancestors of a match", () =>
		Effect.gen(function* () {
			(yield* loaded())
				.childEmit(ShellChrome, ChromeEvents.FilteredPages({ value: "deep" }))
				.expect(HtmlLocator.role("treeitem"))
				.toHaveCount(3)
				.expect(HtmlLocator.role("treeitem", { name: /Deep/ }))
				.toExist();
		}),
	);

	it.effect("a branch toggle is a button", () =>
		Effect.gen(function* () {
			(yield* loaded())
				.click(
					Locator.inside(
						HtmlLocator.role("treeitem", { name: /Gamma/ }),
						HtmlLocator.role("button", { name: "Collapse" }),
					),
				)
				.expect(HtmlLocator.role("button", { name: "Expand" }))
				.toHaveCount(1);
		}),
	);

	it.effect("folding a branch hides its children", () =>
		Effect.gen(function* () {
			const scene = yield* loaded();
			scene
				.click(
					Locator.inside(
						HtmlLocator.role("treeitem", { name: /Gamma/ }),
						Locator.attr("data-state", "open"),
					),
				)
				.expect(Locator.attr("data-state", "closed"))
				.toHaveCount(1);
			const s = (yield* Story.make(SidebarNoDeps, props))
				.shared(WorkspaceContext, studio)
				.loaded("pages", pages)
				.loaded("locked", [])
				.send(SidebarMessage.ToggledBranch({ pageId: "a" }));
			assert.deepStrictEqual(s.model.folded, ["a"]);
			(yield* HtmlScene.make(SidebarNoDeps, props))
				.shared(WorkspaceContext, studio)
				.given(s.model, { pages, locked: [] })
				.expect(HtmlLocator.role("treeitem"))
				.toHaveCount(3);
		}),
	);

	it.effect("dropping a page on another moves it through PlacePage", () =>
		Effect.gen(function* () {
			(yield* loaded())
				.drop(
					Locator.inside(
						HtmlLocator.role("treeitem", { name: /Gamma/ }),
						Locator.attr("data-part", "branch-control"),
					),
					{
						data: { "application/x-notara-page": "a2" },
						y: 14,
						height: 28,
					},
				)
				.expectExact(
					PlacePage.make({
						workspaceId: "w1",
						move: {
							id: "a2",
							fromParentId: "a",
							parentId: "c",
							order: ["a2"],
						},
					}),
				)
				.resolve(PlacePage, SidebarMessage.SucceededPageOp());
		}),
	);
});

describe("Sidebar (Story)", () => {
	const story = () =>
		Story.make(SidebarNoDeps, props).pipe(
			Effect.map((s) =>
				s
					.shared(WorkspaceContext, studio)
					.loaded("pages", pages)
					.loaded("locked", []),
			),
		);

	it.effect("a template pick creates the page, then opens it", () =>
		Effect.gen(function* () {
			const s = yield* story();
			s.send(SidebarMessage.ClickedNewPage());
			assert.isTrue(s.model.choosingTemplate);
			s.send(SidebarMessage.PickedTemplate({ templateId: "t1" }))
				.expectExact(CreatePage.make({ workspaceId: "w1", templateId: "t1" }))
				.resolve(
					CreatePage,
					SidebarMessage.SucceededCreatePage({ pageId: "n1" }),
				)
				.expectExact(
					Router.Push.make({
						route: AppRoute.Page({ params: { slug: "studio", pageId: "n1" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
			assert.isFalse(s.model.choosingTemplate);
		}),
	);

	it.effect("deleting the open page leaves it for the workspace", () =>
		Effect.gen(function* () {
			(yield* story())
				.send(SidebarMessage.ClickedDelete({ pageId: "a1" }))
				.expectExact(DeletePage.make({ workspaceId: "w1", pageId: "a1" }))
				.resolve(
					DeletePage,
					SidebarMessage.SucceededDeletePage({ pageId: "a1" }),
				)
				.expectExact(
					Router.Push.make({
						route: AppRoute.Workspace({ params: { slug: "studio" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
		}),
	);

	it.effect("favorite and icon go through UpdatePage", () =>
		Effect.gen(function* () {
			const s = yield* story();
			s.send(SidebarMessage.ClickedFavorite({ pageId: "c", isFavorite: true }))
				.expectExact(
					UpdatePage.make({
						workspaceId: "w1",
						pageId: "c",
						patch: { isFavorite: true },
					}),
				)
				.resolve(UpdatePage, SidebarMessage.SucceededPageOp())
				.send(SidebarMessage.MeasuredIcon({ pageId: "c", top: 10, left: 20 }))
				.send(SidebarMessage.PickedIcon({ icon: "🚀" }))
				.expectExact(
					UpdatePage.make({
						workspaceId: "w1",
						pageId: "c",
						patch: { icon: "🚀" },
					}),
				);
			assert.strictEqual(s.model.iconPicker, null);
			s.resolve(UpdatePage, SidebarMessage.SucceededPageOp());
		}),
	);

	it.effect("a failed write raises an error toast", () =>
		Effect.gen(function* () {
			(yield* story())
				.shared(ToastProvider, { toasts: [] })
				.send(SidebarMessage.FailedPageOp({ action: "move", reason: "nope" }))
				.sent(
					ToastProvider,
					ToastMessage.Pushed({
						title: "Failed to move page: nope",
						kind: "error",
					}),
				);
		}),
	);

	it.effect("sign out from the switcher goes up to the app", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(SidebarNoDeps, props))
				.shared(WorkspaceContext, studio)
				.loaded("pages", pages)
				.loaded("locked", [])
				.childEmit(WorkspaceBar, BarEvents.SignedOut())
				.emitted(SidebarEvents.SignedOut());
		}),
	);

	it.effect("Help asks the shell for the tour", () =>
		Effect.gen(function* () {
			(yield* story())
				.send(SidebarMessage.ClickedHelp())
				.emitted(SidebarEvents.RequestedTour());
		}),
	);
});

describe("TemplatePicker", () => {
	const templates = [
		{ id: "t1", title: "Meeting Notes", icon: "📋", description: "Agenda" },
	];

	it.effect("offers a blank page, then the templates", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(TemplatePickerNoDeps, { workspaceId: "w1" }))
				.loaded("templates", templates)
				.expect(HtmlLocator.role("button", { name: /Blank page/ }))
				.toExist()
				.expect(HtmlLocator.role("button", { name: /Meeting Notes/ }))
				.toExist();
		}),
	);

	it.effect("arrows then Enter pick a template; Escape closes", () =>
		Effect.gen(function* () {
			(yield* Story.make(TemplatePickerNoDeps, { workspaceId: "w1" }))
				.loaded("templates", templates)
				.send(TemplatePickerMessage.PressedKey({ key: "ArrowDown" }))
				.send(TemplatePickerMessage.PressedKey({ key: "Enter" }))
				.emitted(TemplatePickerEvents.Picked({ templateId: "t1" }))
				.send(TemplatePickerMessage.PressedKey({ key: "Escape" }))
				.emitted(TemplatePickerEvents.RequestedClose());
		}),
	);
});

describe("EmojiPicker", () => {
	it("finds emoji by label or tag", () => {
		assert.isTrue(searchEmoji("rocket")?.some((e) => e.emoji === "🚀"));
		assert.strictEqual(searchEmoji("  "), null);
	});

	it.effect("Remove picks no icon", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(EmojiPicker, { top: 0, left: 0 }))
				.click(HtmlLocator.role("button", { name: "Remove" }))
				.emitted(EmojiPickerEvents.Picked({ emoji: null }));
		}),
	);
});
