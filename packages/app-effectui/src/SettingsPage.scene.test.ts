import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SettingsPageNoDeps } from "./SettingsPage.ts";

const acme = {
	id: "w1",
	name: "Acme",
	slug: "acme",
	role: "owner" as const,
	inviteToken: "tok",
};
const props = { slug: "acme", origin: "https://notara.test" };

describe("SettingsPage", () => {
	it.effect("a slug the user does not belong to is 'not found'", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsPageNoDeps, {
				...props,
				slug: "other",
			});
			scene
				.loaded("workspaces", [acme])
				.expect(HtmlLocator.role("heading", { name: "Workspace not found" }))
				.toExist();
		}),
	);

	it.effect("opens on Members and links back to the workspace", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsPageNoDeps, props);
			scene
				.loaded("workspaces", [acme])
				.expect(HtmlLocator.role("heading", { name: "Acme — Settings" }))
				.toExist()
				.expect(HtmlLocator.role("tab", { name: "Members" }))
				.toHaveAttribute("aria-selected", "true")
				.expect(HtmlLocator.role("link", { name: "← Back to workspace" }))
				.toHaveAttribute("href", "/w/acme");
		}),
	);

	it.effect("tabs switch between Members, API keys and Backups", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsPageNoDeps, props);
			scene
				.loaded("workspaces", [acme])
				.click(HtmlLocator.role("tab", { name: "API keys" }))
				.expect(HtmlLocator.role("tab", { name: "API keys" }))
				.toHaveAttribute("aria-selected", "true")
				.expect(HtmlLocator.role("tab", { name: "Members" }))
				.toHaveAttribute("aria-selected", "false");
		}),
	);

	// The AGPL source offer, under About as in the app.
	it.effect("has the app's About tab", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(SettingsPageNoDeps, props);
			scene
				.loaded("workspaces", [acme])
				.click(HtmlLocator.role("tab", { name: "About" }))
				.expect(HtmlLocator.role("tab", { name: "About" }))
				.toHaveAttribute("aria-selected", "true");
		}),
	);
});
