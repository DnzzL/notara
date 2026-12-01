import { Router } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { AppRoute } from "./routes.ts";
import {
	CreateWorkspace,
	JoinWorkspace,
	WorkspacesMessage,
	WorkspacesPageNoDeps,
} from "./WorkspacesPage.ts";

const acme = {
	id: "w1",
	name: "Acme",
	slug: "acme",
	role: "owner" as const,
	inviteToken: null,
};

const openCreate = HtmlLocator.role("button", { name: "New workspace" });
const createForm = HtmlLocator.role("form", { name: "New workspace" });

describe("WorkspacesPage", () => {
	it.effect("lists my workspaces as links with their role", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspacesPageNoDeps, {});
			scene
				.loaded("workspaces", [acme])
				.expect(HtmlLocator.role("link", { name: "Acme (owner)" }))
				.toHaveAttribute("href", "/w/acme");
		}),
	);

	it.effect("the slug follows the name; creating opens the workspace", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspacesPageNoDeps, {});
			scene
				.loaded("workspaces", [])
				.click(openCreate)
				.type(HtmlLocator.label("Workspace name"), "My Team!")
				.expect(HtmlLocator.label("Slug"))
				.toHaveValue("my-team")
				.submit(createForm)
				.expectExact(
					CreateWorkspace.make({ name: "My Team!", slug: "my-team" }),
				)
				.resolve(
					CreateWorkspace,
					WorkspacesMessage.SucceededOpen({ slug: "my-team" }),
				)
				.expectExact(
					Router.push(
						AppRoute,
						AppRoute.Workspace({ params: { slug: "my-team" } }),
					),
				)
				.resolve(Router.Push, "navigated");
		}),
	);

	it.effect("a refused creation shows the reason and unlocks the form", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspacesPageNoDeps, {});
			scene
				.loaded("workspaces", [])
				.click(openCreate)
				.type(HtmlLocator.label("Workspace name"), "Acme")
				.submit(createForm)
				.resolve(
					CreateWorkspace,
					WorkspacesMessage.FailedOpen({ error: "Slug already taken" }),
				)
				.expect(Locator.text("Slug already taken"))
				.toExist()
				.expect(HtmlLocator.role("button", { name: "Create" }))
				.toBeDisabled(false);
		}),
	);

	it.effect("joins with a pasted invite token", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspacesPageNoDeps, {});
			scene
				.loaded("workspaces", [])
				.click(HtmlLocator.role("button", { name: "Join with invite" }))
				.type(HtmlLocator.label("Invite token"), " inv-123 ")
				.submit(HtmlLocator.role("form", { name: "Join workspace" }))
				.expectExact(JoinWorkspace.make({ token: "inv-123" }))
				.resolve(
					JoinWorkspace,
					WorkspacesMessage.FailedOpen({ error: "Invalid" }),
				);
		}),
	);
});
