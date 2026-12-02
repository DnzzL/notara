import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { failureLabel } from "./failure.ts";
import { PagesTag } from "./queries.ts";
import { ShellApi, type TrashItem, TrashKind } from "./ShellApi.ts";
import { TrashContents, TrashTag } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";

const Op = Schema.Literals(["restore", "purge"]);

export const TrashMessage = UiSchema.TaggedEnum({
	ClickedRestore: { kind: TrashKind, id: Schema.String },
	// Purge is irreversible: first click asks, second confirms (inline, in
	// place of window.confirm).
	ClickedPurge: { kind: TrashKind, id: Schema.String },
	ConfirmedPurge: {},
	CancelledPurge: {},
	ClickedClose: {},
	SucceededOp: { id: Schema.String },
	FailedOp: { op: Op, id: Schema.String, reason: Schema.String },
});

export const TrashEvents = UiSchema.TaggedEnum({ Closed: {} });

// Both ops make the trash and the sidebar tree stale.
const invalidates = () => [TrashTag, PagesTag];

export class RestoreItem extends Command.Service<RestoreItem>()(
	"notara/RestoreItem",
	{
		args: { workspaceId: Schema.String, kind: TrashKind, id: Schema.String },
		success: TrashMessage,
		invalidates,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, kind, id }) =>
				api.restore(workspaceId, kind, id).pipe(
					Effect.match({
						onSuccess: () => TrashMessage.SucceededOp({ id }),
						onFailure: (e) =>
							TrashMessage.FailedOp({ op: "restore", id, reason: e.message }),
					}),
				);
		}),
	);
}

export class PurgeItem extends Command.Service<PurgeItem>()(
	"notara/PurgeItem",
	{
		args: { workspaceId: Schema.String, kind: TrashKind, id: Schema.String },
		success: TrashMessage,
		invalidates,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, kind, id }) =>
				api.purge(workspaceId, kind, id).pipe(
					Effect.match({
						onSuccess: () => TrashMessage.SucceededOp({ id }),
						onFailure: (e) =>
							TrashMessage.FailedOp({ op: "purge", id, reason: e.message }),
					}),
				);
		}),
	);
}

const fmt = (ts: string | null) => (ts ? new Date(ts).toLocaleString() : "—");

const without = (id: string) => (busy: ReadonlyArray<string>) =>
	busy.filter((b) => b !== id);

const Target = Schema.Struct({ kind: TrashKind, id: Schema.String });

export const TrashModalNoDeps = Html.component({
	name: "TrashModal",
	props: Schema.Struct({ workspaceId: Schema.String }),
	model: Schema.Struct({
		// Rows with an op in flight: ops on different rows run side by side.
		busy: Schema.Array(Schema.String),
		confirming: Schema.NullOr(Target),
	}),
	message: TrashMessage,
	events: TrashEvents,
	restore: false,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	queries: {
		trash: {
			query: TrashContents,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: () => ({ busy: [], confirming: null }),
	update: {
		ClickedRestore: ($, { kind, id }) =>
			$.model.busy.includes(id)
				? $.model
				: $.evolve({ busy: (b) => [...b, id] }).run(
						RestoreItem.make({ workspaceId: $.props.workspaceId, kind, id }),
					),
		ClickedPurge: ($, { kind, id }) => $.evolve({ confirming: { kind, id } }),
		CancelledPurge: ($) => $.evolve({ confirming: null }),
		ConfirmedPurge: ($) => {
			const target = $.model.confirming;
			return target === null || $.model.busy.includes(target.id)
				? $.model
				: $.evolve({ busy: (b) => [...b, target.id], confirming: null }).run(
						PurgeItem.make({ workspaceId: $.props.workspaceId, ...target }),
					);
		},
		ClickedClose: ($) => $.emit(TrashEvents.Closed()),
		SucceededOp: ($, { id }) => $.evolve({ busy: without(id) }),
		FailedOp: ($, { op, id, reason }) =>
			$.evolve({ busy: without(id) }).send(
				ToastProvider,
				ToastMessage.Pushed({
					title: `Couldn't ${op}: ${reason}`,
					kind: "error",
				}),
			),
	},
	view: (h, model) => {
		const row = (item: TrashItem) => {
			const asking =
				model.confirming?.id === item.id && model.confirming.kind === item.kind;
			const disabled = model.busy.includes(item.id);
			const target = { kind: item.kind, id: item.id };
			const button = (
				variant: "primary" | "secondary" | "danger" | "ghost",
				label: string,
				message: typeof TrashMessage.Type,
				off = false,
			) =>
				kit
					.button(h, { variant, size: "sm" })
					.attr("disabled", off ? "" : undefined)
					.on("click", message)
					.children(label);
			return kit
				.cardItem(h, { look: "listItem" })
				.key(`${item.kind}:${item.id}`)
				.children(
					h.div
						.class("flex items-center gap-2.5")
						.children(
							h.span
								.class("font-semibold text-sm text-text")
								.children(item.label || "Untitled"),
							h.code
								.class(
									"[font-family:var(--font-mono)] text-[12px] bg-surface-3 rounded px-1.5 py-0.5 text-text-3",
								)
								.children(item.kind),
						),
					h.div
						.class("flex items-center justify-between gap-2")
						.children(
							h.span
								.class("text-[12px] text-text-3")
								.children(`Deleted ${fmt(item.deletedAt)}`),
							h.div
								.class("flex gap-1.5")
								.children(
									asking
										? [
												button(
													"danger",
													"Confirm delete forever",
													TrashMessage.ConfirmedPurge(),
												),
												button(
													"secondary",
													"Cancel",
													TrashMessage.CancelledPurge(),
												),
											]
										: [
												button(
													"secondary",
													"Restore",
													TrashMessage.ClickedRestore(target),
													disabled,
												),
												button(
													"danger",
													"Delete forever",
													TrashMessage.ClickedPurge(target),
													disabled,
												),
											],
								),
						),
				);
		};
		const section = (
			label: string,
			kind: TrashKind,
			items: ReadonlyArray<TrashItem>,
		) => {
			const mine = items.filter((i) => i.kind === kind);
			return mine.length === 0
				? null
				: h.section
						.key(kind)
						.class("mb-5")
						.children(
							h.h3
								.class(
									"text-[11.5px] font-semibold mb-2.5 text-text-3 uppercase tracking-[0.06em]",
								)
								.children(label),
							h.ul
								.class("list-none m-0 p-0 flex flex-col gap-0.5")
								.children(mine.map(row)),
						);
		};
		return kit.modal(
			h,
			{
				title: "Trash",
				onClose: TrashMessage.ClickedClose(),
				wide: true,
			},
			h.p
				.class("text-[13.5px] text-text-2 leading-relaxed mb-4")
				.children(
					"Deleted pages, databases, and records are kept here and can be restored. Items are permanently removed automatically after the retention period.",
				),
			AsyncResult.match(h.queries.trash, {
				onInitial: () =>
					h.p
						.class("text-text-3 text-sm")
						.attr("aria-busy", "true")
						.children("Loading…"),
				onFailure: (failure) => {
					const label = failureLabel("Couldn't load trash", failure);
					return h.p
						.class("text-danger text-sm")
						.attr("role", "alert")

						.attr("title", label)
						.attr("aria-label", label)
						.children("Couldn't load trash");
				},
				onSuccess: ({ value }) =>
					value.length === 0
						? h.div
								.class("flex flex-col items-center text-center px-4 pt-7 pb-3")
								.children(
									h.p
										.class(
											"[font-family:var(--font-title)] text-[17px] font-bold text-text tracking-[-0.02em] mb-1.5",
										)
										.children("Trash is empty"),
									h.p
										.class(
											"text-[13.5px] text-text-3 leading-relaxed max-w-[280px]",
										)
										.children(
											"Deleted items will show up here until they're permanently removed.",
										),
								)
						: h.div.children(
								section("Pages", "page", value),
								section("Databases", "database", value),
								section("Records", "record", value),
							),
			}),
		);
	},
});

export const TrashModal = TrashModalNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(RestoreItem.layer, PurgeItem.layer, TrashContents.layer),
	),
);
