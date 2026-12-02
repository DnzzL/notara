import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { ImportModal } from "./ImportModal.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";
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
export const WorkspaceBar = Html.component({
	name: "WorkspaceBar",
	reads: { ws: { owner: WorkspaceContext, optional: true } },
	model: Schema.Struct({
		dialog: Schema.NullOr(Schema.Literals(["import", "members"])),
	}),
	message: BarMessage,
	events: BarEvents,
	// Passed on to the switcher: the sidebar's collapse button.
	slots: ["trailing"],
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
		return h.div.children(
			WorkspaceSwitcher(h, {
				slots: { trailing: h.slots.trailing },
				onEmit: {
					OpenedImport: () => BarMessage.OpenedImport(),
					OpenedMembers: () => BarMessage.OpenedMembers(),
					OpenedTrash: () => BarMessage.OpenedTrash(),
					SignedOut: () => BarMessage.SignedOut(),
				},
			}),
			h.reads.ws !== undefined &&
				model.dialog === "import" &&
				ImportModal(h, {
					onEmit: { Closed: () => BarMessage.ClosedDialog() },
				}),
			h.reads.ws !== undefined &&
				model.dialog === "members" &&
				WorkspaceSettingsModal(h, {
					onEmit: { Closed: () => BarMessage.ClosedDialog() },
				}),
		);
	},
});
