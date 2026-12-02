import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { DbApi } from "./DbApi.ts";
import { DatabaseSummary, DatabasesTag, fieldWidth } from "./dbDomain.ts";
import { popoverClass, popoverStyle } from "./dbEditors.ts";
import { focusName, NameInput } from "./dbFieldShared.ts";
import { INHERIT_FONT, popoverBox, ui } from "./dbUi.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const TitlePatch = Schema.Struct({
	titleLabel: Schema.optional(Schema.String),
	titleHidden: Schema.optional(Schema.Boolean),
});

export class UpdateDatabase extends Command.Service<UpdateDatabase>()(
	"notara/UpdateDatabase",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			patch: TitlePatch,
		},
		success: Schema.Void,
		error: Schema.String,
		invalidates: () => [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, patch }) =>
				api
					.updateDatabase(workspaceId, databaseId, patch)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

/** Issues UpdateDatabase; `ok` and `failed` are the caller's messages. */
export const updateTitle = <M>(
	args: {
		readonly workspaceId: string;
		readonly databaseId: string;
		readonly patch: typeof TitlePatch.Type;
	},
	ok: M,
	failed: (reason: string) => M,
) =>
	UpdateDatabase.make(args).pipe(
		Command.match({ onSuccess: () => ok, onFailure: failed }),
	);

export const TitleMessage = UiSchema.TaggedEnum({
	ClickedMenu: {},
	ClosedMenu: {},
	ClickedRename: {},
	ChangedName: { value: Schema.String },
	PressedNameKey: { key: Schema.String },
	BlurredName: {},
	ClickedHide: {},
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Ttl = TitleMessage;

export const TitleHeaderNoDeps = Html.component({
	name: "TitleHeader",
	props: Schema.Struct({ database: DatabaseSummary }),
	model: Schema.Struct({
		mode: Schema.Literals(["closed", "menu", "rename"]),
		name: Schema.String,
	}),
	message: TitleMessage,
	reads: {
		toasts: { owner: ToastProvider, optional: true },
		ws: WorkspaceContext,
	},
	restore: false,
}).make({
	init: () => ({ mode: "closed" as const, name: "" }),
	update: ($, message) => {
		const { database } = $.props;
		const workspaceId = $.reads.ws.workspace.id;
		const closed = $.evolve({ mode: "closed" });
		const write = (patch: typeof TitlePatch.Type) =>
			updateTitle<typeof Ttl.Type>(
				{ workspaceId, databaseId: database.id, patch },
				Ttl.SucceededWrite(),
				(reason) => Ttl.FailedWrite({ reason }),
			);
		const rename = () => {
			const name = $.model.name.trim();
			return name === "" || name === (database.titleLabel || "Name")
				? closed
				: closed.run(write({ titleLabel: name }));
		};
		return Ttl.match(message, {
			ClickedMenu: () =>
				$.evolve({ mode: $.model.mode === "closed" ? "menu" : "closed" }),
			ClosedMenu: () => ($.model.mode === "rename" ? rename() : closed),
			ClickedRename: () =>
				$.evolve({
					mode: "rename",
					name: database.titleLabel || "Name",
				}).run(focusName),
			ChangedName: ({ value }) => $.evolve({ name: value }),
			PressedNameKey: ({ key }) =>
				key === "Enter" ? rename() : key === "Escape" ? closed : $.model,
			BlurredName: () => ($.model.mode === "rename" ? rename() : $.model),
			ClickedHide: () => closed.run(write({ titleHidden: true })),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't change the column: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const { database } = h.props;
		const label = database.titleLabel || "Name";
		const anchor = `--col-title-${database.id}`;
		const item = (message: typeof Ttl.Type, text: string) =>
			kit
				.menuItem(h, { look: "columnRow" })
				.attr("role", "menuitem")
				.style(INHERIT_FONT)
				.on("click", message)
				.children(text);
		return h.th
			.key("__title__")
			.class(ui.titleTh)
			.attr("data-field-id", "__title__")
			.style({ minWidth: "180px", width: `${fieldWidth("text")}px` })
			.children(
				kit
					.button(h, { look: "headerLabel" })
					.attr("aria-label", `${label} menu`)
					.attr("aria-haspopup", "menu")
					.attr("aria-expanded", model.mode === "closed" ? "false" : "true")
					.style({ ...INHERIT_FONT, anchorName: anchor })
					.on("click", Ttl.ClickedMenu())
					.children(
						h.span.style({ opacity: "0.7", fontSize: "14px" }).children("🌐"),
						h.span
							.style({
								fontWeight: "500",
								overflow: "hidden",
								textOverflow: "ellipsis",
							})
							.children(label),
					),
				model.mode !== "closed" &&
					h.div
						.popover("auto", true)
						.attr("data-fit", "")
						.on("toggle", ({ newState }) =>
							newState === "closed" ? Ttl.ClosedMenu() : undefined,
						)
						.class(popoverClass(false, ""))
						.style({
							...popoverStyle(false, anchor, "200px", "8px"),
							...popoverBox,
						})
						.children(
							model.mode === "rename"
								? h.div.style({ padding: "4px" }).children(
										kit
											.input(h)
											.ref(NameInput)
											.attr("name", "field-rename")
											.attr("aria-label", "Column name")
											.value(model.name)
											.on("input", ({ value }) => Ttl.ChangedName({ value }))
											.on("keydown", ({ key }) => Ttl.PressedNameKey({ key }))
											.on("blur", Ttl.BlurredName())
											.style({
												width: "100%",
												border: "1px solid var(--accent)",
												borderRadius: "4px",
												padding: "4px 8px",
												fontSize: "13px",
												outline: "none",
											}),
									)
								: h.div
										.attr("role", "menu")
										.attr("aria-label", label)
										.children(
											item(Ttl.ClickedRename(), "Rename column"),
											item(Ttl.ClickedHide(), "Hide column"),
										),
						),
			);
	},
});

export const TitleHeader = TitleHeaderNoDeps.pipe(
	Component.provide(UpdateDatabase.layer),
);

export const ShowTitleMessage = UiSchema.TaggedEnum({
	ClickedShow: {},
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Show = ShowTitleMessage;

/** The toolbar's button that brings a hidden title column back. */
export const ShowTitleNoDeps = Html.component({
	name: "ShowTitle",
	props: Schema.Struct({ database: DatabaseSummary }),
	model: Schema.Null,
	message: ShowTitleMessage,
	reads: {
		toasts: { owner: ToastProvider, optional: true },
		ws: WorkspaceContext,
	},
	restore: false,
}).make({
	init: () => null,
	update: ($, message) =>
		Show.match(message, {
			ClickedShow: () =>
				$.run(
					updateTitle<typeof Show.Type>(
						{
							workspaceId: $.reads.ws.workspace.id,
							databaseId: $.props.database.id,
							patch: { titleHidden: false },
						},
						Show.SucceededWrite(),
						(reason) => Show.FailedWrite({ reason }),
					),
				),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't show the column: ${reason}`,
						kind: "error",
					}),
				),
		}),
	view: (h) =>
		kit
			.button(h, { look: "ghost" })
			.attr("title", "Show the title column")
			.on("click", Show.ClickedShow())
			.children(`Show ${h.props.database.titleLabel || "Name"} column`),
});

export const ShowTitle = ShowTitleNoDeps.pipe(
	Component.provide(UpdateDatabase.layer),
);

// ── "+": a new property ──────────────────────────────────────────────────────
