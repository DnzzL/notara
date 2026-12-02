import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { Role } from "./adminDomain.ts";
import { Workspace } from "./domain.ts";

// The workspace being viewed, shared with everything below the shell: what
// used to travel as `origin`, `slug` and `workspace` props through every layer.
// A component reads it with `reads: { ws: WorkspaceContext }` (optional where
// it also shows with no workspace, as the switcher on a dead-end page).
export const WorkspaceValue = Schema.Struct({
	/** Where the app is served from: invite and share links start with it. */
	origin: Schema.String,
	slug: Schema.String,
	workspace: Workspace,
	role: Role,
});
export type WorkspaceValue = typeof WorkspaceValue.Type;

export const workspaceValue = (
	workspace: Workspace,
	origin: string,
): WorkspaceValue => ({
	origin,
	slug: workspace.slug,
	workspace,
	role: workspace.role,
});

export const WorkspaceContext = Html.component({
	name: "WorkspaceContext",
	props: Schema.Struct({ workspace: Workspace, origin: Schema.String }),
	model: Schema.Null,
	message: Schema.Never,
	shares: {
		value: ({ props }) => workspaceValue(props.workspace, props.origin),
		schema: WorkspaceValue,
	},
	restore: false,
}).make({
	init: () => null,
	update: ($) => $.model,
});
