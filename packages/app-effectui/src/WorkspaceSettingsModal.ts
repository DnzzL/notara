import { Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AuditEntry, WorkspaceDetails } from "./adminDomain.ts";
import { ApiAuditLog } from "./adminQueries.ts";
import { modal } from "./appUi.ts";
import { MembersPanel } from "./MembersPanel.ts";

// ── Owner-only: what API keys wrote ──────────────────────────────────────────

export const ApiActivityMessage = UiSchema.TaggedEnum({
	SelectedKey: { keyId: Schema.String },
	LoadedAudit: { rows: Schema.Array(AuditEntry) },
});

// The key picker lists every key seen so far, not only those in the current
// (possibly filtered) result, so a filter never removes its own way back.
export const ApiActivityNoDeps = Html.component({
	name: "ApiActivity",
	props: Schema.Struct({ workspaceId: Schema.String }),
	model: Schema.Struct({
		keyId: Schema.String,
		known: Schema.Record(Schema.String, Schema.String),
	}),
	message: ApiActivityMessage,
	queries: {
		audit: {
			query: ApiAuditLog,
			args: ({ props, model }) => ({
				workspaceId: props.workspaceId,
				keyId: model.keyId,
			}),
			onChange: (result) =>
				ApiActivityMessage.LoadedAudit({
					rows: AsyncResult.isSuccess(result) ? result.value : [],
				}),
		},
	},
	restore: false,
}).make({
	init: () => ({ keyId: "", known: {} }),
	update: {
		SelectedKey: ($, { keyId }) => $.evolve({ keyId }),
		LoadedAudit: ($, { rows }) =>
			$.evolve({
				known: {
					...$.model.known,
					...Object.fromEntries(rows.map((a) => [a.keyId, a.keyName])),
				},
			}),
	},
	view: (h, model) => {
		const rows = AsyncResult.isSuccess(h.queries.audit)
			? h.queries.audit.value
			: [];
		return h.section.class("mb-5").children(
			h.h3
				.class(
					"text-[11.5px] font-semibold mb-2.5 text-text-3 uppercase tracking-[0.06em]",
				)
				.children("API activity"),
			h.select
				.class(
					"mb-2 px-2 py-1 border border-border rounded-lg text-[12px] bg-surface-2 text-text",
				)
				.attr("name", "audit-key")
				.attr("aria-label", "Filter by key")
				.value(model.keyId)
				.on("change", ({ value }) =>
					ApiActivityMessage.SelectedKey({ keyId: value }),
				)
				.children(
					h.option.attr("value", "").children("All keys"),
					Object.entries(model.known).map(([id, name]) =>
						h.option.key(id).attr("value", id).children(name),
					),
				),
			rows.length === 0
				? h.p.class("text-[12px] text-text-3").children("No API writes yet.")
				: h.ul
						.class(
							"list-none p-0 m-0 flex flex-col gap-1 max-h-[220px] overflow-y-auto",
						)
						.children(
							rows.map((a) =>
								h.li
									.key(a.id)
									.class("text-[12px] text-text-2")
									.children(
										h.span
											.class("text-text-3")
											.children(new Date(a.at).toLocaleString()),
										" ",
										h.span.class("font-medium text-text").children(a.keyName),
										` ${a.operation}${a.target ? ` · ${a.target}` : ""}`,
									),
							),
						),
		);
	},
});

export const ApiActivity = ApiActivityNoDeps.pipe(
	Component.provide(ApiAuditLog.layer),
);

// ── The dialog ───────────────────────────────────────────────────────────────

export const WorkspaceSettingsMessage = UiSchema.TaggedEnum({
	ClickedClose: {},
});
export const WorkspaceSettingsEvents = UiSchema.TaggedEnum({ Closed: {} });

export const WorkspaceSettingsModal = Html.component({
	name: "WorkspaceSettingsModal",
	props: Schema.Struct({ workspace: WorkspaceDetails, origin: Schema.String }),
	model: Schema.Null,
	message: WorkspaceSettingsMessage,
	events: WorkspaceSettingsEvents,
	restore: false,
}).make({
	init: () => null,
	update: {
		ClickedClose: ($) => $.emit(WorkspaceSettingsEvents.Closed()),
	},
	view: (h) =>
		modal(
			h,
			{
				title: `Workspace settings — ${h.props.workspace.name}`,
				onClose: WorkspaceSettingsMessage.ClickedClose(),
			},
			MembersPanel(h, {
				props: { workspace: h.props.workspace, origin: h.props.origin },
			}),
			h.props.workspace.role === "owner" &&
				ApiActivity(h, { props: { workspaceId: h.props.workspace.id } }),
		),
});
