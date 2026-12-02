import { assert, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";
import { vi } from "vitest";
import { App } from "./App.ts";
import { DbApi } from "./DbApi.ts";
import { FakeAdminApi, FakeAuthApi } from "./fakes.ts";
import { NotaraApi, NotaraApiError } from "./NotaraApi.ts";
import { AppRoute } from "./routes.ts";
import { ShareApi } from "./ShareApi.ts";
import { ShellApi, ShellApiError, type TrashItem } from "./ShellApi.ts";

// effect 4.2's TestHost reports a failing Subscription (ChildFailed). Node has
// no EventSource/window, which PagePeople's presence stream reaches for.
vi.stubGlobal(
	"EventSource",
	class {
		addEventListener() {}
		close() {}
	},
);
vi.stubGlobal("window", {
	addEventListener() {},
	removeEventListener() {},
});

const workspace = { id: "w1", name: "Spike WS", slug: "spike" };
const details = {
	...workspace,
	role: "owner" as const,
	inviteToken: "inv-1",
};
const member = {
	userId: "u2",
	name: "Grace",
	email: "grace@example.com",
	role: "member" as const,
};
const page = {
	id: "p1",
	title: "Welcome page",
	icon: null,
	parentId: null,
	sortOrder: 1,
	isDeleted: false,
	isFavorite: false,
};

// A fake server: signed out until signIn succeeds with the right password.
const FakeApi = (initiallySignedIn: boolean) =>
	Effect.gen(function* () {
		const signedIn = yield* Ref.make(initiallySignedIn);
		const notara = Layer.succeed(
			NotaraApi,
			NotaraApi.of({
				session: Ref.get(signedIn).pipe(
					Effect.map((on) =>
						on
							? { id: "u1", emailDomain: "example.com", isAnonymous: false }
							: null,
					),
				),
				instanceInfo: Effect.succeed({
					version: "test",
					licence: "AGPL-3.0-or-later",
					sourceUrl: "https://example.com/src",
				}),
				publicPage: () => Effect.fail(new NotaraApiError({ message: "gone" })),
				llmsTxt: Effect.fail(new NotaraApiError({ message: "no" })),
				startDemo: Effect.succeed({ slug: "demo" }),
				adminData: Effect.fail(new NotaraApiError({ message: "no" })),
				deleteUser: () => Effect.void,
				signIn: (_email, password) =>
					password === "secret"
						? Ref.set(signedIn, true)
						: Effect.fail(
								new NotaraApiError({ message: "Invalid email or password" }),
							),
				workspaces: Effect.succeed([details]),
				pages: () => Effect.succeed([page]),
				updateBlock: () => Effect.void,
				createBlock: () => Effect.void,
				deleteBlock: () => Effect.void,
				reparentBlock: () => Effect.succeed([]),
				moveBlock: () => Effect.succeed([]),
				uploadFile: () => Effect.void,
				blocks: () =>
					Effect.succeed([
						{
							id: "b1",
							type: "paragraph",
							content: "<p>Hello body</p>",
							parentId: null,
							index: 0,
						},
					]),
			}),
		);
		return Layer.mergeAll(
			notara,
			FakeAuthApi("u1"),
			FakeAdminApi([details], {
				members: () => Effect.succeed([member]),
				joinWorkspace: (token) =>
					token === "good"
						? Effect.succeed(details)
						: Effect.fail(new NotaraApiError({ message: "bad token" })),
			}),
		);
	});

const trashed: TrashItem = {
	kind: "page",
	id: "p9",
	label: "Old plan",
	deletedAt: null,
};

// A fake trash: restore/purge take the item out of it.
const FakeShell = Effect.gen(function* () {
	const trash = yield* Ref.make<ReadonlyArray<TrashItem>>([trashed]);
	const without = (id: string) =>
		Ref.update(trash, (items) => items.filter((i) => i.id !== id));
	return Layer.succeed(
		ShellApi,
		ShellApi.of({
			search: () => Effect.succeed([]),
			trash: () => Ref.get(trash),
			restore: (_w, _k, id) => without(id),
			// Purge fails: the toast is the only feedback.
			purge: () => Effect.fail(new ShellApiError({ message: "locked" })),
			createPage: () => Effect.succeed("p2"),
			updatePage: () => Effect.void,
			deletePage: () => Effect.void,
			placePage: () => Effect.void,
			templates: () => Effect.succeed([]),
			lockedPageIds: () => Effect.succeed([]),
			backlinks: () => Effect.succeed([]),
			exportPage: () => Effect.succeed({ title: "", markdown: "" }),
		}),
	);
});

const AppTest = (url: string, signedIn = false) =>
	Layer.unwrap(
		Effect.zipWith(FakeApi(signedIn), FakeShell, (api, shell) =>
			Layer.mergeAll(
				Router.memory({ routes: AppRoute, url }),
				TestHost.layer(),
				// Database views these scenarios never open: present only so the
				// App's requirements are met.
				Layer.succeed(
					DbApi,
					DbApi.of({ pageDatabases: () => Effect.succeed([]) } as never),
				),
				// The page header reads the members for its "Edited by" line.
				Layer.succeed(
					ShareApi,
					ShareApi.of({ members: () => Effect.succeed([]) } as never),
				),
				api,
				shell,
			),
		),
	);

const appProps = Effect.map(Router.props(AppRoute), (props) => ({
	...props,
	origin: "http://localhost",
}));

const currentUrl = Effect.map(Router.Router, (router) => router.location().url);

it.layer(AppTest("/w/spike/p/p1"), { buildPerTest: true })("App", (it) => {
	it.effect(
		"signed out: deep link redirects to login; sign in lands on the workspace list",
		() =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/login");

				yield* play.type(HtmlLocator.label("Email"), "spike@example.com");
				yield* play.type(HtmlLocator.label("Password"), "wrong");
				yield* play.click(HtmlLocator.role("button", { name: "Sign in" }));
				yield* TestClock.adjust("1 second");
				yield* play.expect(Locator.text("Invalid email or password")).toExist();

				yield* play.type(HtmlLocator.label("Password"), "secret");
				yield* play.click(HtmlLocator.role("button", { name: "Sign in" }));
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/workspaces");
				yield* play
					.expect(HtmlLocator.role("link", { name: "Spike WS (owner)" }))
					.toExist();
			}),
	);
});

// `/` and `/workspaces` once rendered two different pages: `/` was a bare
// unstyled list. Both must be the themed workspace cards.
it.layer(AppTest("/", true), { buildPerTest: true })(
	"App (signed in, /)",
	(it) => {
		it.effect("/ shows the same themed workspace page as /workspaces", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				yield* play
					.expect(HtmlLocator.role("link", { name: "Spike WS (owner)" }))
					.toHaveAttribute("class", "workspace-card");
			}),
		);
	},
);

it.layer(AppTest("/w/spike/p/p1", true), { buildPerTest: true })(
	"App (signed in)",
	(it) => {
		it.effect("a deep link opens the page through the RPC seam", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/w/spike/p/p1");
				yield* play
					.expect(HtmlLocator.role("heading", { name: "Welcome page" }))
					.toExist();
			}),
		);

		it.effect(
			"trash: open from the workspace menu, restore an item, it leaves the list",
			() =>
				Effect.gen(function* () {
					const play = yield* HtmlPlay.make(App, yield* appProps);
					yield* TestClock.adjust("1 second");
					yield* play.click(HtmlLocator.role("button", { name: "Spike WS" }));
					yield* play.click(HtmlLocator.role("menuitem", { name: "Trash" }));
					yield* TestClock.adjust("1 second");
					yield* play.expect(Locator.text("Old plan")).toExist();
					yield* play.click(HtmlLocator.role("button", { name: "Restore" }));
					yield* TestClock.adjust("1 second");
					yield* play.expect(Locator.text("Trash is empty")).toExist();
				}),
		);

		// The modal <dialog> makes the page inert: its toasts must show inside.
		it.effect("trash: a failed purge toasts inside the open dialog", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				yield* play.click(HtmlLocator.role("button", { name: "Spike WS" }));
				yield* play.click(HtmlLocator.role("menuitem", { name: "Trash" }));
				yield* TestClock.adjust("1 second");
				yield* play.click(
					HtmlLocator.role("button", { name: "Delete forever" }),
				);
				yield* play.click(
					HtmlLocator.role("button", { name: "Confirm delete forever" }),
				);
				yield* TestClock.adjust("1 second");
				yield* play
					.expect(
						Locator.inside(
							HtmlLocator.role("dialog", { name: "Trash" }),
							HtmlLocator.role("alert"),
						),
					)
					.toHaveText("Couldn't purge: locked");
			}),
		);

		// On a phone the sidebar is a transformed drawer: a fixed overlay inside
		// it is laid out in the drawer, not the viewport.
		it.effect("trash and templates open outside the sidebar", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				const outside = (name: string) =>
					Effect.gen(function* () {
						yield* TestClock.adjust("1 second");
						yield* play.expect(HtmlLocator.role("dialog", { name })).toExist();
						yield* play
							.expect(
								Locator.inside(
									Locator.attr("data-sidebar", "true"),
									HtmlLocator.role("dialog", { name }),
								),
							)
							.toBeAbsent();
					});
				yield* play.click(HtmlLocator.role("button", { name: "Spike WS" }));
				yield* play.click(HtmlLocator.role("menuitem", { name: "Trash" }));
				yield* outside("Trash");
				yield* play.click(HtmlLocator.role("button", { name: "Close" }));
				yield* play.click(HtmlLocator.role("button", { name: "New page" }));
				yield* outside("Choose a template");
			}),
		);
	},
);

it.layer(AppTest("/settings/spike", true), { buildPerTest: true })(
	"App settings (signed in)",
	(it) => {
		it.effect(
			"owner opens settings: members tab, invite link, API keys tab",
			() =>
				Effect.gen(function* () {
					const play = yield* HtmlPlay.make(App, yield* appProps);
					yield* TestClock.adjust("1 second");
					yield* play
						.expect(
							HtmlLocator.role("heading", { name: "Spike WS — Settings" }),
						)
						.toExist();
					// Shared state: the session's user id reaches the panel below the gate.
					yield* play.expect(Locator.text("Grace")).toExist();
					yield* play
						.expect(HtmlLocator.role("button", { name: "Remove Grace" }))
						.toExist();
					yield* play.click(HtmlLocator.role("tab", { name: "API keys" }));
					yield* TestClock.adjust("1 second");
					yield* play.expect(Locator.text("No keys yet")).toExist();
				}),
		);
	},
);

it.layer(AppTest("/join/good", true), { buildPerTest: true })(
	"App join link (signed in)",
	(it) => {
		it.effect("a valid invite lands in the workspace, on its first page", () =>
			Effect.gen(function* () {
				yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/w/spike/p/p1");
			}),
		);
	},
);

it.layer(AppTest("/join/bad", true), { buildPerTest: true })(
	"App join link (bad token)",
	(it) => {
		it.effect("an invalid invite says so", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				yield* play
					.expect(HtmlLocator.role("heading", { name: "Invalid invite link" }))
					.toExist();
			}),
		);
	},
);

it.layer(AppTest("/reset-password?token=t0k"), { buildPerTest: true })(
	"App reset link (signed out)",
	(it) => {
		it.effect("the auth screens stay reachable without a session", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/reset-password?token=t0k");
				yield* play
					.expect(HtmlLocator.role("heading", { name: "New password" }))
					.toExist();
			}),
		);
	},
);

it.layer(AppTest("/w/spike", true), { buildPerTest: true })(
	"App sign out",
	(it) => {
		// As the old front does on /:slug: no "Pick a page" dead end.
		it.effect("the workspace root opens its first page", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/w/spike/p/p1");
				yield* play
					.expect(HtmlLocator.role("heading", { name: "Welcome page" }))
					.toExist();
			}),
		);

		it.effect("signing out from the workspace menu lands on login", () =>
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(App, yield* appProps);
				yield* TestClock.adjust("1 second");
				yield* play.click(HtmlLocator.role("button", { name: "Spike WS" }));
				yield* play.click(HtmlLocator.role("menuitem", { name: "Sign out" }));
				yield* TestClock.adjust("1 second");
				assert.strictEqual(yield* currentUrl, "/login");
				yield* play
					.expect(HtmlLocator.role("heading", { name: "Welcome back" }))
					.toExist();
			}),
		);
	},
);
