import { Component, Router } from "@effect/ui";
import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	BacklinksMessage,
	BacklinksPanelNoDeps,
	snippetOf,
} from "./BacklinksPanel.ts";
import { PageHeaderMessage, PageHeaderNoDeps, SavePage } from "./PageHeader.ts";
import { ExportPage, PageMenuMessage, PageMenuNoDeps } from "./PageMenu.ts";
import { othersOf } from "./PresenceAvatars.ts";
import { AppRoute } from "./routes.ts";
import {
	CapturePageShared,
	SharePageEvents,
	SharePageMessage,
	SharePageModal,
	SharePageModalNoDeps,
	WritePermissions,
} from "./SharePageModal.ts";
import {
	CopyLink,
	SetSharing,
	ShareToWebMessage,
	ShareToWebSectionNoDeps,
	WaitBeforeResetCopied,
} from "./ShareToWebSection.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import { workspaceScene, workspaceStory } from "./testWorkspace.ts";

const page = {
	id: "p1",
	title: "Roadmap",
	icon: null,
	parentId: null,
	sortOrder: 0,
	isDeleted: false,
	isFavorite: false,
};
const header = { workspaceId: "w1", page };

describe("PageHeader", () => {
	it.effect("clicking the title opens it for renaming, Enter saves", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(PageHeaderNoDeps, header))
				.loaded("members", [])
				.click(HtmlLocator.role("heading", { name: "Roadmap" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Page title"), "Roadmap 2027")
				.fire(HtmlLocator.label("Page title"), "keydown", { key: "Enter" })
				.expectExact(
					SavePage.make({
						workspaceId: "w1",
						pageId: "p1",
						patch: { title: "Roadmap 2027" },
					}),
				)
				.resolve(SavePage, PageHeaderMessage.SucceededSavePage())
				.expect(HtmlLocator.role("heading"))
				.toExist();
		}),
	);

	it.effect("an unchanged title or Escape saves nothing", () =>
		Effect.gen(function* () {
			const s = (yield* workspaceStory(PageHeaderNoDeps, header))
				.loaded("members", [])
				.send(PageHeaderMessage.ClickedTitle())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PageHeaderMessage.BlurredTitle())
				.expectNone()
				.send(PageHeaderMessage.ClickedTitle())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PageHeaderMessage.ChangedTitle({ value: "Other" }))
				.send(PageHeaderMessage.PressedTitleKey({ key: "Escape" }))
				.expectNone();
			assert.strictEqual(s.model.draft, null);
		}),
	);

	it.effect("names the last editor: a member, or an API key", () =>
		Effect.gen(function* () {
			const members = [{ userId: "u2", name: "Linus", email: "l@x.io" }];
			(yield* workspaceScene(PageHeaderNoDeps, {
				workspaceId: "w1",
				page: { ...page, updatedBy: "u2", updatedByKeyName: null },
			}))
				.loaded("members", members)
				.expect(Locator.text("Edited by Linus"))
				.toHaveAttribute("title", "Edited by Linus");
			(yield* workspaceScene(PageHeaderNoDeps, {
				workspaceId: "w1",
				page: { ...page, updatedBy: "u2", updatedByKeyName: "ci-bot" },
			}))
				.loaded("members", members)
				.expect(Locator.text("Edited by ci-bot (API key)"))
				.toExist();
			// An editor no longer a member: no name, no line.
			(yield* workspaceScene(PageHeaderNoDeps, {
				workspaceId: "w1",
				page: { ...page, updatedBy: "gone", updatedByKeyName: null },
			}))
				.loaded("members", members)
				.expect(Locator.text("Edited by Linus"))
				.toBeAbsent();
		}),
	);

	it.effect("the star toggles the favorite", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(PageHeaderNoDeps, header))
				.loaded("members", [])
				.send(PageHeaderMessage.ClickedFavorite())
				.expectExact(
					SavePage.make({
						workspaceId: "w1",
						pageId: "p1",
						patch: { isFavorite: true },
					}),
				)
				.resolve(SavePage, PageHeaderMessage.SucceededSavePage());
		}),
	);
});

describe("PageMenu", () => {
	const props = { workspaceId: "w1", pageId: "p1" };

	it.effect("lists share and exports; Share opens the share modal", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(PageMenuNoDeps, props))
				.click(HtmlLocator.role("button", { name: "⋯" }))
				.expect(HtmlLocator.role("menuitem"))
				.toHaveCount(3)
				.click(HtmlLocator.role("menuitem", { name: "Share…" }))
				.expect(HtmlLocator.role("menu"))
				.toBeAbsent()
				.childEmit(SharePageModal, SharePageEvents.RequestedClose());
		}),
	);

	it.effect("arrows and Enter run the export with databases", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(PageMenuNoDeps, props))
				.send(PageMenuMessage.ClickedTrigger())
				.send(PageMenuMessage.PressedKey({ key: "ArrowDown" }))
				.send(PageMenuMessage.PressedKey({ key: "ArrowDown" }))
				.send(PageMenuMessage.PressedKey({ key: "Enter" }))
				.expectExact(
					ExportPage.make({
						workspaceId: "w1",
						pageId: "p1",
						includeDatabases: true,
					}),
				)
				.resolve(ExportPage, PageMenuMessage.SucceededExport());
		}),
	);
});

describe("SharePageModal", () => {
	const props = { workspaceId: "w1", pageId: "p1" };
	const members = [
		{ userId: "u1", name: "Ada", email: "ada@x.io" },
		{ userId: "u2", name: "Linus", email: "linus@x.io" },
	];
	const open = {
		direct: [],
		inheritedFromPageId: null,
		inherited: [],
		revision: "r1",
	};
	const locked = {
		...open,
		direct: [
			{
				relation: "editor" as const,
				subject: { type: "user" as const, id: "u2" },
			},
		],
	};

	it.effect("a manager sees the members to add, never themself", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(SharePageModalNoDeps, props))
				.loaded("acl", open)
				.loaded("members", members)
				.loaded("canManage", true)
				.loaded("me", "u1")
				.expect(
					Locator.text("🌐 Open to all workspace members (workspace default)."),
				)
				.toExist()
				.click(HtmlLocator.role("button", { name: "+ Add member" }))
				.expect(Locator.text("linus@x.io"))
				.toExist()
				.expect(Locator.text("ada@x.io"))
				.toBeAbsent();
		}),
	);

	it.effect("a grant is one write at the shown revision", () =>
		Effect.gen(function* () {
			const s = (yield* workspaceStory(SharePageModalNoDeps, props))
				.loaded("acl", open)
				.loaded("members", members)
				.loaded("canManage", true)
				.loaded("me", "u1")
				.send(
					SharePageMessage.ClickedGrant({ userId: "u2", relation: "editor" }),
				)
				.expectHas(
					WritePermissions.make({
						workspaceId: "w1",
						pageId: "p1",
						revision: "r1",
						write: {
							set: [
								{ subject: { type: "user", id: "u2" }, relation: "editor" },
							],
							remove: [],
						},
					}),
				);
			assert.isTrue(s.model.pending);
			s.resolve(CapturePageShared, Component.noop);
			// A second click while the first write runs sends nothing more.
			s.keepPending(WritePermissions)
				.send(
					SharePageMessage.ClickedRemove({
						subject: { type: "user", id: "u2" },
					}),
				)
				.resolve(WritePermissions, SharePageMessage.SucceededWrite());
			assert.isFalse(s.model.pending);
		}),
	);

	it.effect("a restricted page says so; a stale write warns", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(SharePageModalNoDeps, props))
				.loaded("acl", locked)
				.loaded("members", members)
				.loaded("canManage", false)
				.loaded("me", "u1")
				.expect(Locator.text("🔒 This page is restricted to specific people."))
				.toExist()
				.expect(
					Locator.text("You can view sharing settings but not change them."),
				)
				.toExist();
			(yield* workspaceStory(SharePageModalNoDeps, props))
				.loaded("acl", locked)
				.loaded("members", members)
				.loaded("canManage", true)
				.loaded("me", "u1")
				.shared(ToastProvider, { toasts: [] })
				.send(SharePageMessage.FailedWrite({ reason: "x", stale: true }))
				.sent(
					ToastProvider,
					ToastMessage.Pushed({
						title: "Sharing was changed elsewhere. Refreshed — please retry.",
						kind: "warning",
					}),
				);
		}),
	);
});

describe("ShareToWebSection", () => {
	const props = { workspaceId: "w1", pageId: "p1" };

	it.effect("a published page shows its link; Copy says so for 2s", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ShareToWebSectionNoDeps, props))
				.loaded("token", "tok")
				.expect(Locator.text("https://notara.test/p/tok"))
				.toExist()
				.click(HtmlLocator.role("button", { name: "Copy" }))
				.resolve(CopyLink, ShareToWebMessage.CopiedLink())
				.expect(HtmlLocator.role("button", { name: "Copied!" }))
				.toExist()
				.resolve(WaitBeforeResetCopied, ShareToWebMessage.ExpiredCopied())
				.expect(HtmlLocator.role("button", { name: "Copy" }))
				.toExist();
		}),
	);

	it.effect("the switch publishes through SetSharing", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(ShareToWebSectionNoDeps, props))
				.loaded("token", null)
				.send(ShareToWebMessage.ToggledPublic({ enabled: true }))
				.expectExact(
					SetSharing.make({ workspaceId: "w1", pageId: "p1", enabled: true }),
				)
				.resolve(SetSharing, ShareToWebMessage.SucceededSetSharing());
		}),
	);
});

describe("BacklinksPanel", () => {
	const props = { workspaceId: "w1", pageId: "p1" };
	const link = {
		blockId: "b1",
		pageId: "p9",
		pageTitle: "Meeting notes",
		blockType: "paragraph",
		content: "see Roadmap",
	};

	it("a page-link block reads as a linked page", () => {
		assert.strictEqual(
			snippetOf({ ...link, blockType: "pageLink" }),
			"🔗 Linked page",
		);
	});

	it.effect("folded count, then the linking pages; a click opens one", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BacklinksPanelNoDeps, props))
				.loaded("links", [link])
				.expect(HtmlLocator.role("button", { name: "▶1 backlink" }))
				.toExist()
				.click(HtmlLocator.role("button", { name: "▶1 backlink" }))
				.expect(Locator.text("see Roadmap"))
				.toExist();
			(yield* workspaceStory(BacklinksPanelNoDeps, props))
				.loaded("links", [link])
				.send(BacklinksMessage.ClickedBacklink({ pageId: "p9" }))
				.expectExact(
					Router.Push.make({
						route: AppRoute.Page({ params: { slug: "acme", pageId: "p9" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
		}),
	);
});

describe("PagePresence", () => {
	it("shows everyone on the page but the viewer", () => {
		const people = [
			{ userId: "me", name: "Ada Lovelace" },
			{ userId: "u2", name: "Linus Torvalds" },
		];
		assert.deepStrictEqual(
			othersOf(people, "me").map((p) => p.userId),
			["u2"],
		);
	});
});
