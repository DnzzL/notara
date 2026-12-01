import { Component } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { AboutPanel } from "./AboutPanel.ts";
import { AdminMessage, AdminPageNoDeps, DeleteUser } from "./AdminPage.ts";
import { AgentsPage } from "./AgentsPage.ts";
import { DemoBanner } from "./DemoBanner.ts";
import { parseOperations, rewriteAttachmentUrls } from "./domain.ts";
import {
	CaptureEvent,
	LandingEvents,
	LandingMessage,
	LandingPageNoDeps,
	StartDemo,
} from "./LandingPage.ts";
import { PrivacyPage, TermsPage } from "./Legal.ts";
import { PublicPage, ReadOnlyEditor } from "./PublicPage.ts";

describe("legal pages", () => {
	it.effect("privacy states the consent rule and links back to the app", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(PrivacyPage, {});
			scene
				.expect(HtmlLocator.role("heading", { name: "Privacy Policy" }))
				.toExist()
				.expect(Locator.text("← Notara"))
				.toExist();
		}),
	);

	it.effect("terms render their heading", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(TermsPage, {});
			scene
				.expect(HtmlLocator.role("heading", { name: "Terms of Service" }))
				.toExist();
		}),
	);
});

describe("AgentsPage", () => {
	it.effect("lists the operations /llms.txt advertises", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(AgentsPage, {
				origin: "https://notes.example.com",
			});
			scene
				.loaded(
					"llms",
					"## Read operations\n- listPages: list pages\n## Write operations\n- createPage: make one\n",
				)
				.expect(HtmlLocator.role("heading", { name: "Read keys allow (1)" }))
				.toExist()
				.expect(Locator.text("createPage: make one"))
				.toExist();
		}),
	);

	it.effect("without a usable /llms.txt it points at the file", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(AgentsPage, { origin: "http://x" });
			scene
				.loaded("llms", "<!doctype html>")
				.expect(Locator.text("The live list of operations is in "))
				.toExist();
		}),
	);

	it("parseOperations: no read section = not the generated file", () => {
		assert.strictEqual(parseOperations("nothing here"), null);
	});
});

describe("PublicPage", () => {
	const data = {
		page: { id: "p", title: "Shared title", icon: null, coverUrl: null },
		blocks: [
			{ id: "b1", type: "paragraph", content: "<p>Body text</p>" },
			{ id: "b2", type: "pageLink", content: "" },
		],
		databases: {},
		orphanDatabaseIds: [],
	};

	it.effect(
		"shows the page, and a placeholder for what the server blanked",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(PublicPage, { token: "tok" });
				scene
					.loaded("page", data)
					.expect(HtmlLocator.role("heading", { name: "Shared title" }))
					.toExist()
					.expectMount(
						ReadOnlyEditor({ type: "paragraph", content: "<p>Body text</p>" }),
					)
					.expect(Locator.text("Linked page — not part of this shared page"))
					.toExist();
			}),
	);

	it.effect(
		"a shared database is a read-only table, orphans after the blocks",
		() =>
			Effect.gen(function* () {
				const database = {
					fields: [
						{
							id: "f1",
							name: "Status",
							type: "select",
							options: ["Todo", "Done"],
						},
						{ id: "f2", name: "Done", type: "checkbox", options: null },
					],
					records: [
						{
							id: "r1",
							title: "Write spec",
							values: { Status: "Done", Done: true },
						},
						{
							id: "r2",
							title: "Ship beta",
							values: { Status: "Todo", Done: false },
						},
					],
				};
				const scene = yield* HtmlScene.make(PublicPage, { token: "tok" });
				scene
					.loaded("page", {
						...data,
						blocks: [{ id: "b1", type: "database", content: "d1" }],
						databases: { d1: database, d2: database },
						orphanDatabaseIds: ["d2"],
					})
					.expect(HtmlLocator.role("columnheader", { name: "Status" }))
					.toHaveCount(2)
					.expect(Locator.text("Write spec"))
					.toHaveCount(2)
					.expect(Locator.text("Table — not part of this shared page"))
					.toBeAbsent();
			}),
	);

	it.effect("every refusal reads the same: the link does not work", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(PublicPage, { token: "dead" });
			scene
				.loadFailed("page", "gone")
				.expect(
					HtmlLocator.role("heading", { name: "This page isn't available" }),
				)
				.toExist();
		}),
	);

	it("attachment URLs point at the public route, once", () => {
		const once = rewriteAttachmentUrls("/attachments/a.png", "t k");
		assert.strictEqual(once, "/api/public/pages/t%20k/attachments/a.png");
		assert.strictEqual(rewriteAttachmentUrls(once, "t k"), once);
	});
});

describe("DemoBanner", () => {
	it.effect("can be dismissed", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(DemoBanner, {});
			scene
				.expect(Locator.text("temporary demo workspace"))
				.toExist()
				.click(HtmlLocator.role("button", { name: "Dismiss demo notice" }))
				.expect(Locator.text("temporary demo workspace"))
				.toBeAbsent();
		}),
	);
});

describe("AboutPanel", () => {
	it.effect("shows the instance's own source URL", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(AboutPanel, {});
			scene
				.loaded("instance", {
					version: "1.2.3",
					licence: "AGPL-3.0-or-later",
					sourceUrl: "https://git.example.com/fork",
				})
				.expect(Locator.text("1.2.3"))
				.toExist()
				.expect(
					HtmlLocator.role("link", { name: "https://git.example.com/fork" }),
				)
				.toExist();
		}),
	);

	it.effect(
		"when the instance cannot be read, upstream's source is named",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(AboutPanel, {});
				scene
					.loadFailed("instance", "offline")
					.expect(HtmlLocator.role("link", { name: "github.com/DnzzL/notara" }))
					.toExist();
			}),
	);
});

describe("LandingPage", () => {
	const demo = HtmlLocator.role("button", { name: "Try the live demo →" });

	it.effect("the demo button only exists where the server runs a demo", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(LandingPageNoDeps, {});
			scene
				.loaded("instance", { version: "d", licence: "l", sourceUrl: "s" })
				.expect(demo)
				.toBeAbsent();
			const demoScene = yield* HtmlScene.make(LandingPageNoDeps, {});
			demoScene
				.loaded("instance", {
					version: "d",
					licence: "l",
					sourceUrl: "s",
					demoMode: true,
				})
				.expect(demo)
				.toExist();
		}),
	);

	it.effect("starting the demo locks the button and emits the workspace", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(LandingPageNoDeps, {});
			scene
				.loaded("instance", {
					version: "d",
					licence: "l",
					sourceUrl: "s",
					demoMode: true,
				})
				.click(demo)
				.expect(HtmlLocator.role("button", { name: "Starting demo…" }))
				.toBeDisabled()
				.expectExact(StartDemo.make())
				.resolve(
					StartDemo,
					LandingMessage.SucceededStartDemo({ slug: "demo-1" }),
				)
				.emitted(LandingEvents.StartedDemo({ slug: "demo-1" }));
		}),
	);

	it.effect("a refused demo unlocks the button and says why", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(LandingPageNoDeps, {});
			scene
				.loaded("instance", {
					version: "d",
					licence: "l",
					sourceUrl: "s",
					demoMode: true,
				})
				.click(demo)
				.resolve(StartDemo, LandingMessage.FailedStartDemo({ error: "busy" }))
				.expect(Locator.text("Could not start the demo: busy"))
				.toExist()
				.expect(demo)
				.toBeDisabled(false);
		}),
	);

	it.effect(
		"clicking Get the source records the event (no-op without consent)",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(LandingPageNoDeps, {});
				scene
					.loaded("instance", { version: "d", licence: "l", sourceUrl: "s" })
					.click(HtmlLocator.role("link", { name: "Get the source →" }))
					.expectExact(
						CaptureEvent.make({
							event: "get_source_clicked",
							location: "hero",
						}),
					)
					.resolve(CaptureEvent, Component.noop);
			}),
	);
});

describe("AdminPage", () => {
	const data = {
		users: [
			{
				id: "u1",
				name: "Ada",
				email: "ada@example.com",
				createdAt: "2026-01-01",
				workspace_count: 2,
			},
		],
		workspaces: [],
	};

	it.effect("a non-admin gets Access denied, not an error", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(AdminPageNoDeps, {});
			scene
				.loadFailed("directory", "forbidden")
				.expect(HtmlLocator.role("heading", { name: "Access denied" }))
				.toExist();
		}),
	);

	it.effect(
		"deleting a user asks first, then calls once, then hides the row",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(AdminPageNoDeps, {});
				scene
					.loaded("directory", data)
					.click(HtmlLocator.role("button", { name: "Delete ada@example.com" }))
					.expectNone()
					.click(
						HtmlLocator.role("button", {
							name: "Confirm delete ada@example.com",
						}),
					)
					.expectExact(DeleteUser.make({ userId: "u1" }))
					.resolve(
						DeleteUser,
						AdminMessage.SucceededDeleteUser({ userId: "u1" }),
					)
					.expect(Locator.text("ada@example.com"))
					.toBeAbsent();
			}),
	);
});
