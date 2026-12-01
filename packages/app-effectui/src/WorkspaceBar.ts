import { Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { MyWorkspaceDetails } from "./adminQueries.ts";
import { ImportModal } from "./ImportModal.ts";
import { WorkspaceSettingsModal } from "./WorkspaceSettingsModal.ts";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher.ts";

export const BarMessage = UiSchema.TaggedEnum({
	OpenedImport: {},
	OpenedMembers: {},
	OpenedTrash: {},
	ClosedDialog: {},
	SignedOut: {},
});

export const BarEvents = UiSchema.TaggedEnum({
	SignedOut: {},
	OpenedTrash: {},
});

// The top bar of a workspace: the switcher, and the dialogs it opens. It owns
// which dialog is up; each dialog is mounted only while open, so it starts
// fresh every time. The sidebar mounts it and shows Trash itself, outside its
// drawer (Import and Members are native modal dialogs, in the top layer).
export const WorkspaceBarNoDeps = Html.component({
	name: "WorkspaceBar",
	props: Schema.Struct({ slug: Schema.String, origin: Schema.String }),
	model: Schema.Struct({
		dialog: Schema.NullOr(Schema.Literals(["import", "members"])),
	}),
	message: BarMessage,
	events: BarEvents,
	// Passed on to the switcher: the sidebar's collapse button.
	slots: ["trailing"],
	queries: { workspaces: { query: MyWorkspaceDetails, args: () => ({}) } },
	restore: false,
}).make({
	init: () => ({ dialog: null }),
	update: {
		OpenedImport: ($) => $.evolve({ dialog: "import" }),
		OpenedMembers: ($) => $.evolve({ dialog: "members" }),
		OpenedTrash: ($) => $.emit(BarEvents.OpenedTrash()),
		ClosedDialog: ($) => $.evolve({ dialog: null }),
		SignedOut: ($) => $.emit(BarEvents.SignedOut()),
	},
	view: (h, model) => {
		const current = AsyncResult.isSuccess(h.queries.workspaces)
			? h.queries.workspaces.value.find((w) => w.slug === h.props.slug)
			: undefined;
		return h.div.children(
			WorkspaceSwitcher(h, {
				props: { slug: h.props.slug },
				slots: { trailing: h.slots.trailing },
				onEmit: {
					OpenedImport: () => BarMessage.OpenedImport(),
					OpenedMembers: () => BarMessage.OpenedMembers(),
					OpenedTrash: () => BarMessage.OpenedTrash(),
					SignedOut: () => BarMessage.SignedOut(),
				},
			}),
			current !== undefined &&
				model.dialog === "import" &&
				ImportModal(h, {
					props: { workspaceId: current.id },
					onEmit: { Closed: () => BarMessage.ClosedDialog() },
				}),
			current !== undefined &&
				model.dialog === "members" &&
				WorkspaceSettingsModal(h, {
					props: { workspace: current, origin: h.props.origin },
					onEmit: { Closed: () => BarMessage.ClosedDialog() },
				}),
		);
	},
});

export const WorkspaceBar = WorkspaceBarNoDeps.pipe(
	Component.provide(MyWorkspaceDetails.layer),
);
