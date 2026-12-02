import { Effect } from "effect";
import { HtmlScene } from "effect/ui/html/testing";
import { Story } from "effect/ui/testing";
import {
	WorkspaceContext,
	type WorkspaceValue,
	workspaceValue,
} from "./WorkspaceContext.ts";

/** The one way a scene builds the workspace context: `.shared(WorkspaceContext, testWorkspace())`. */
export const testWorkspace = (
	overrides: Partial<WorkspaceValue["workspace"]> & { origin?: string } = {},
): WorkspaceValue => {
	const { origin = "https://notara.test", ...workspace } = overrides;
	return workspaceValue(
		{
			id: "w1",
			name: "Acme",
			slug: "acme",
			role: "owner",
			inviteToken: "tok1",
			...workspace,
		},
		origin,
	);
};

/** `HtmlScene.make` / `Story.make` with the workspace context already shared. */
export const workspaceScene = ((component: never, props: never) =>
	HtmlScene.make(component, props).pipe(
		Effect.map((s) => s.shared(WorkspaceContext, testWorkspace())),
	)) as unknown as typeof HtmlScene.make;

export const workspaceStory = ((component: never, props: never) =>
	Story.make(component, props).pipe(
		Effect.map((s) => s.shared(WorkspaceContext, testWorkspace())),
	)) as unknown as typeof Story.make;
