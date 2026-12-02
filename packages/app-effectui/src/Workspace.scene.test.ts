import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { testWorkspace } from "./testWorkspace.ts";
import { WorkspaceRoute, WorkspaceShell } from "./Workspace.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const page = {
	id: "p1",
	title: "Welcome page",
	icon: null,
	parentId: null,
	sortOrder: 1,
	isDeleted: false,
	isFavorite: false,
};
const ctx = testWorkspace({ name: "Spike WS", slug: "spike" });
const workspace = ctx.workspace;

describe("WorkspaceShell", () => {
	it.effect("an unknown page id says so", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspaceShell, {
				workspaceId: workspace.id,
				pageId: "nope",
			});
			scene
				.shared(WorkspaceContext, ctx)
				.loaded("pages", [page])
				.expect(Locator.text("Page not found"))
				.toExist();
		}),
	);
});

describe("WorkspaceRoute", () => {
	const props = { slug: "nope", pageId: null, origin: "http://x" };

	it.effect("an unknown workspace offers a way back to the list", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WorkspaceRoute, props);
			scene
				.loaded("workspaces", [workspace])
				.expect(Locator.text("Workspace not found"))
				.toExist()
				.expect(HtmlLocator.role("link", { name: "Go to your workspaces" }))
				.toHaveAttribute("href", "/workspaces");
		}),
	);
});
