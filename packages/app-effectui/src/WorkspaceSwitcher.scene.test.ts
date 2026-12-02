import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { testWorkspace } from "./testWorkspace.ts";
import { BarEvents, WorkspaceBar } from "./WorkspaceBar.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";
import {
	SignOut,
	SwitcherEvents,
	SwitcherMessage,
	WorkspaceSwitcher,
	WorkspaceSwitcherNoDeps,
} from "./WorkspaceSwitcher.ts";

const ws = (id: string, name: string, slug: string) => ({
	id,
	name,
	slug,
	role: "owner" as const,
	inviteToken: null,
});
const toggle = HtmlLocator.role("button", { name: "Acme" });

describe("WorkspaceSwitcher", () => {
	it.effect(
		"shows the current workspace; the menu lists all and links to settings",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(WorkspaceSwitcherNoDeps, {});
				scene
					.shared(WorkspaceContext, testWorkspace())
					.loaded("workspaces", [
						ws("w1", "Acme", "acme"),
						ws("w2", "Beta", "beta"),
					])
					.expect(HtmlLocator.role("menu"))
					.toBeAbsent()
					.expect(HtmlLocator.role("heading", { name: "Acme", level: 2 }))
					.toExist()
					.click(toggle)
					.expect(HtmlLocator.role("menuitem", { name: "Beta" }))
					.toHaveAttribute("href", "/w/beta")
					.expect(HtmlLocator.role("menuitem", { name: "Settings" }))
					.toHaveAttribute("href", "/settings/acme")
					.click(HtmlLocator.role("menuitem", { name: "Beta" }))
					.expect(HtmlLocator.role("menu"))
					.toBeAbsent();
			}),
	);

	it.effect(
		"Import, Members and Trash close the menu and tell the parent",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(WorkspaceSwitcherNoDeps, {});
				scene
					.shared(WorkspaceContext, testWorkspace())
					.loaded("workspaces", [ws("w1", "Acme", "acme")])
					.click(toggle)
					.click(HtmlLocator.role("menuitem", { name: "Import" }))
					.emitted(SwitcherEvents.OpenedImport())
					.expect(HtmlLocator.role("menu"))
					.toBeAbsent()
					.click(toggle)
					.click(
						HtmlLocator.role("menuitem", { name: "Members & API activity" }),
					)
					.emitted(SwitcherEvents.OpenedMembers())
					.click(toggle)
					.click(HtmlLocator.role("menuitem", { name: "Trash" }))
					.emitted(SwitcherEvents.OpenedTrash());
			}),
	);

	it.effect("signing out calls the server first, then tells the parent", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspaceSwitcherNoDeps, {});
			scene
				.shared(WorkspaceContext, testWorkspace())
				.loaded("workspaces", [ws("w1", "Acme", "acme")])
				.click(toggle)
				.click(HtmlLocator.role("menuitem", { name: "Sign out" }))
				.expectExact(SignOut.make())
				.resolve(SignOut, SwitcherMessage.SucceededSignOut())
				.emitted(SwitcherEvents.SignedOut());
		}),
	);
});

describe("WorkspaceBar", () => {
	// The sidebar shows Trash, outside its mobile drawer.
	it.effect("the switcher's Trash asks the sidebar for the trash dialog", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(WorkspaceBar, {}))
				.shared(WorkspaceContext, testWorkspace())
				.childEmit(WorkspaceSwitcher, SwitcherEvents.OpenedTrash())
				.emitted(BarEvents.OpenedTrash());
		}),
	);
});
