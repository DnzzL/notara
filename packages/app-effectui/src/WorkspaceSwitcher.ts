import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AuthApi } from "./AuthApi.ts";
import { MyWorkspaceDetails } from "./adminQueries.ts";
import { AppRoute } from "./routes.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

export const SwitcherMessage = UiSchema.TaggedEnum({
	ToggledMenu: {},
	ClosedMenu: {},
	ClickedImport: {},
	ClickedMembers: {},
	ClickedTrash: {},
	ClickedSignOut: {},
	SucceededSignOut: {},
	FailedSignOut: { error: Schema.String },
});

export const SwitcherEvents = UiSchema.TaggedEnum({
	OpenedImport: {},
	OpenedMembers: {},
	OpenedTrash: {},
	SignedOut: {},
});

export class SignOut extends Command.Service<SignOut>()("notara/SignOut", {
	success: SwitcherMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return () =>
				auth.signOut.pipe(
					Effect.match({
						onSuccess: () => SwitcherMessage.SucceededSignOut(),
						onFailure: (e) =>
							SwitcherMessage.FailedSignOut({ error: e.message }),
					}),
				);
		}),
	);
}

const AVATAR =
	"w-[26px] h-[26px] rounded bg-accent text-white text-xs font-bold flex items-center justify-center shrink-0 tracking-[-0.02em]";
const SECTION_LABEL =
	"[font-family:var(--font-mono)] text-[9.5px] font-medium uppercase tracking-[0.12em] text-text-3 px-2.5 pt-1 pb-[5px]";

export const WorkspaceSwitcherNoDeps = Html.component({
	name: "WorkspaceSwitcher",
	// The workspace being viewed; none on a dead-end page.
	reads: { ws: { owner: WorkspaceContext, optional: true } },
	model: Schema.Struct({
		open: Schema.Boolean,
		error: Schema.NullOr(Schema.String),
	}),
	message: SwitcherMessage,
	events: SwitcherEvents,
	// What sits right of the name in the app: the sidebar's collapse button.
	slots: ["trailing"],
	queries: { workspaces: { query: MyWorkspaceDetails, args: () => ({}) } },
	restore: false,
}).make({
	init: () => ({ open: false, error: null }),
	update: {
		ToggledMenu: ($) => $.evolve({ open: !$.model.open }),
		ClosedMenu: ($) => $.evolve({ open: false }),
		ClickedImport: ($) =>
			$.evolve({ open: false }).emit(SwitcherEvents.OpenedImport()),
		ClickedMembers: ($) =>
			$.evolve({ open: false }).emit(SwitcherEvents.OpenedMembers()),
		ClickedTrash: ($) =>
			$.evolve({ open: false }).emit(SwitcherEvents.OpenedTrash()),
		ClickedSignOut: ($) => $.evolve({ open: false }).run(SignOut.make()),
		SucceededSignOut: ($) => $.emit(SwitcherEvents.SignedOut()),
		FailedSignOut: ($, { error }) => $.evolve({ error }),
	},
	subscriptions: ({ model }) => [
		model.open &&
			HtmlSubscription.shortcuts([
				{
					key: "Escape",
					message: SwitcherMessage.ClosedMenu(),
					whileTyping: true,
				},
			]),
	],
	// packages/app's WorkspaceSwitcher markup and classes; links stay links.
	view: (h, model) => {
		const workspaces = AsyncResult.isSuccess(h.queries.workspaces)
			? h.queries.workspaces.value
			: [];
		const current = workspaces.find((w) => w.slug === h.reads.ws?.slug);
		const avatar = (name: string) =>
			h.span
				.class(AVATAR)
				.attr("aria-hidden", "true")
				.children(name[0]?.toUpperCase() ?? "?");
		const link = (label: string, href: string) =>
			kit
				.menuLink(h, { look: "workspaceRow" })
				.attr("role", "menuitem")
				.attr("href", href)
				.on("click", SwitcherMessage.ClosedMenu())
				.children(label);
		const item = (label: string, message: typeof SwitcherMessage.Type) =>
			kit
				.menuItem(h, { look: "workspaceRow" })
				.attr("role", "menuitem")
				.on("click", message)
				.children(label);
		const label = (text: string) => h.div.class(SECTION_LABEL).children(text);
		return h.div
			.class("relative px-2 pb-1.5 pt-2 border-b border-border-sb")
			.children(
				h.div.class("flex items-center gap-0.5").children(
					// A heading for the workspace, kept from NO-8 for landmarks.
					h.h2
						.class("m-0 flex flex-1 min-w-0 text-[13.5px] font-normal")
						.children(
							kit
								.button(h, { look: "workspaceTrigger" })
								.attr("aria-haspopup", "menu")
								.attr("aria-expanded", model.open ? "true" : "false")
								.attr("title", "Switch workspace")
								.on("click", SwitcherMessage.ToggledMenu())
								.children(
									avatar(current?.name ?? "?"),
									h.span
										.class(
											"flex-1 text-left font-semibold text-[13.5px] overflow-hidden text-ellipsis whitespace-nowrap text-text-sb tracking-[-0.01em]",
										)
										.children(current?.name ?? "Select workspace"),
									h.span
										.class("text-text-sb-3 text-[11px]")
										.attr("aria-hidden", "true")
										.children("▾"),
								),
						),
					h.slots.trailing,
				),
				model.error !== null &&
					h.p
						.class("px-2 pt-1 text-[12px] text-danger")
						.attr("role", "alert")
						.children(model.error),
				model.open &&
					h.div
						.class("fixed inset-0 z-[199]")
						.on("mousedown", SwitcherMessage.ClosedMenu()),
				model.open &&
					kit
						.menu(h, { look: "workspaces", roving: true })
						.attr("aria-label", "Workspaces")
						.children(
							h.div.class("p-1 border-b border-border").children(
								workspaces.map((w) =>
									kit
										.menuLink(h, {
											look: "workspaceRow",
											on: w.id === current?.id,
										})
										.key(w.id)
										.attr("role", "menuitem")
										.attr(
											"href",
											AppRoute.print(
												AppRoute.Workspace({ params: { slug: w.slug } }),
											),
										)
										.attr(
											"aria-current",
											w.id === current?.id ? "true" : undefined,
										)
										.on("click", SwitcherMessage.ClosedMenu())
										.children(
											avatar(w.name),
											h.span.class("min-w-0 truncate").children(w.name),
										),
								),
							),
							h.div
								.class("p-1 border-b border-border")
								.children(
									label("Settings"),
									current !== undefined &&
										link(
											"Settings",
											AppRoute.print(
												AppRoute.Settings({ params: { slug: current.slug } }),
											),
										),
									current !== undefined &&
										item(
											"Members & API activity",
											SwitcherMessage.ClickedMembers(),
										),
									current !== undefined &&
										item("Import", SwitcherMessage.ClickedImport()),
									item("Trash", SwitcherMessage.ClickedTrash()),
								),
							h.div
								.class("p-1 border-b border-border")
								.children(
									label("Account"),
									link(
										"+ New workspace",
										AppRoute.print(AppRoute.Workspaces()),
									),
									link(
										"Join with invite",
										AppRoute.print(AppRoute.Workspaces()),
									),
									link("Admin panel", AppRoute.print(AppRoute.Admin())),
									kit
										.menuItem(h, { look: "workspaceAction" })
										.attr("role", "menuitem")
										.on("click", SwitcherMessage.ClickedSignOut())
										.children("Sign out"),
								),
						),
			);
	},
});

export const WorkspaceSwitcher = WorkspaceSwitcherNoDeps.pipe(
	Component.provide([MyWorkspaceDetails.layer, SignOut.layer]),
);
