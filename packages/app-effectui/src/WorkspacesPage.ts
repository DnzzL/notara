import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AdminApi } from "./AdminApi.ts";
import { slugify, WorkspacesTag } from "./adminDomain.ts";
import { MyWorkspaceDetails } from "./adminQueries.ts";
import { failureLabel } from "./failure.ts";
import { AppRoute } from "./routes.ts";
import * as kit from "./ui/index.ts";

export const WorkspacesMessage = UiSchema.TaggedEnum({
	OpenedPanel: { panel: Schema.Literals(["create", "join"]) },
	ClosedPanel: {},
	ChangedName: { value: Schema.String },
	ChangedSlug: { value: Schema.String },
	ChangedToken: { value: Schema.String },
	SubmittedCreate: {},
	SubmittedJoin: {},
	SucceededOpen: { slug: Schema.String },
	FailedOpen: { error: Schema.String },
});

// Create and join both end by opening the workspace, and both change the
// workspace list: same result message, same invalidation.
export class CreateWorkspace extends Command.Service<CreateWorkspace>()(
	"notara/CreateWorkspace",
	{
		args: { name: Schema.String, slug: Schema.String },
		success: WorkspacesMessage,
		invalidates: () => [WorkspacesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ name, slug }) =>
				admin.createWorkspace(name, slug).pipe(
					Effect.match({
						onSuccess: (w) => WorkspacesMessage.SucceededOpen({ slug: w.slug }),
						onFailure: (e) =>
							WorkspacesMessage.FailedOpen({ error: e.message }),
					}),
				);
		}),
	);
}

export class JoinWorkspace extends Command.Service<JoinWorkspace>()(
	"notara/JoinWorkspace",
	{
		args: { token: Schema.String },
		success: WorkspacesMessage,
		invalidates: () => [WorkspacesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ token }) =>
				admin.joinWorkspace(token).pipe(
					Effect.match({
						onSuccess: (w) => WorkspacesMessage.SucceededOpen({ slug: w.slug }),
						onFailure: (e) =>
							WorkspacesMessage.FailedOpen({ error: e.message }),
					}),
				);
		}),
	);
}

export const WorkspacesPageNoDeps = Html.component({
	name: "WorkspacesPage",
	model: Schema.Struct({
		panel: Schema.NullOr(Schema.Literals(["create", "join"])),
		name: Schema.String,
		slug: Schema.String,
		token: Schema.String,
		submitting: Schema.Boolean,
		error: Schema.NullOr(Schema.String),
	}),
	message: WorkspacesMessage,
	queries: { workspaces: { query: MyWorkspaceDetails, args: () => ({}) } },
	restore: false,
}).make({
	init: () => ({
		panel: null,
		name: "",
		slug: "",
		token: "",
		submitting: false,
		error: null,
	}),
	update: {
		OpenedPanel: ($, { panel }) => $.evolve({ panel, error: null }),
		ClosedPanel: ($) => $.evolve({ panel: null, error: null }),
		// The slug follows the name until the user edits it.
		ChangedName: ($, { value }) =>
			$.evolve({ name: value, slug: slugify(value) }),
		ChangedSlug: ($, { value }) => $.evolve({ slug: value }),
		ChangedToken: ($, { value }) => $.evolve({ token: value }),
		SubmittedCreate: ($) =>
			$.model.submitting || $.model.name === "" || $.model.slug === ""
				? $.model
				: $.evolve({ submitting: true, error: null }).run(
						CreateWorkspace.make({ name: $.model.name, slug: $.model.slug }),
					),
		SubmittedJoin: ($) =>
			$.model.submitting || $.model.token === ""
				? $.model
				: $.evolve({ submitting: true, error: null }).run(
						JoinWorkspace.make({ token: $.model.token.trim() }),
					),
		SucceededOpen: ($, { slug }) =>
			$.run(
				Router.push(AppRoute, AppRoute.Workspace({ params: { slug } })).pipe(
					Command.asNoop,
				),
			),
		FailedOpen: ($, { error }) => $.evolve({ submitting: false, error }),
	},
	view: (h, model) => {
		// The shipping app's inputs carry a placeholder only; aria-label keeps the
		// accessible name without adding a visible label.
		const field = (
			label: string,
			value: string,
			onInput: (value: string) => typeof WorkspacesMessage.Type,
			placeholder: string,
		) =>
			kit
				.input(h)
				.attr("type", "text")
				.attr("aria-label", label)
				.attr("placeholder", placeholder)
				.value(value)
				.on("input", ({ value }) => onInput(value));
		const submit = (label: string) =>
			kit
				.button(h, { variant: "primary", submit: true })
				.attr("disabled", model.submitting ? "" : undefined)
				.children(label);
		const actions = (label: string) =>
			h.div
				.class("form-row")
				.children(
					submit(label),
					kit
						.button(h, { variant: "secondary" })
						.on("click", WorkspacesMessage.ClosedPanel())
						.children("Cancel"),
				);
		const error =
			model.error !== null &&
			h.p.class("auth-error").attr("role", "alert").children(model.error);

		return h.main.class("workspaces-page").children(
			h.h1.children("Your workspaces"),
			AsyncResult.match(h.queries.workspaces, {
				onInitial: () => h.p.attr("aria-busy", "true").children("Loading…"),
				onFailure: (failure) =>
					h.p
						.class("auth-error")
						.attr("role", "alert")

						.attr("title", failureLabel("Could not load workspaces", failure))
						.attr(
							"aria-label",
							failureLabel("Could not load workspaces", failure),
						)
						.children("Could not load workspaces"),
				onSuccess: ({ value }) =>
					h.div.class("workspace-list").children(
						value.map((w) =>
							kit
								.cardLink(h, { look: "workspace" })
								.key(w.id)
								.attr("aria-label", `${w.name} (${w.role})`)
								.attr(
									"href",
									AppRoute.print(
										AppRoute.Workspace({ params: { slug: w.slug } }),
									),
								)
								.children(
									h.span
										.class("workspace-avatar")
										.children(w.name[0]?.toUpperCase() ?? ""),
									h.div.children(
										h.p.class("workspace-name").children(w.name),
										h.p.class("workspace-role").children(w.role),
									),
								),
						),
					),
			}),
			h.div.class("workspace-actions").children(
				model.panel === "create"
					? h.form
							.attr("aria-label", "New workspace")
							.class("workspace-form")
							.on("submit", WorkspacesMessage.SubmittedCreate())
							.children(
								h.h2.children("New workspace"),
								field(
									"Workspace name",
									model.name,
									(value) => WorkspacesMessage.ChangedName({ value }),
									"Workspace name",
								),
								field(
									"Slug",
									model.slug,
									(value) => WorkspacesMessage.ChangedSlug({ value }),
									"slug (url-friendly)",
								),
								error,
								actions("Create"),
							)
					: model.panel === "join"
						? h.form
								.attr("aria-label", "Join workspace")
								.class("workspace-form")
								.on("submit", WorkspacesMessage.SubmittedJoin())
								.children(
									h.h2.children("Join workspace"),
									field(
										"Invite token",
										model.token,
										(value) => WorkspacesMessage.ChangedToken({ value }),
										"Paste invite token",
									),
									error,
									actions("Join"),
								)
						: h.div.class("form-row").children(
								kit
									.button(h, { variant: "primary" })
									.on(
										"click",
										WorkspacesMessage.OpenedPanel({ panel: "create" }),
									)
									.children("New workspace"),
								kit
									.button(h, { variant: "secondary" })
									.on("click", WorkspacesMessage.OpenedPanel({ panel: "join" }))
									.children("Join with invite"),
							),
			),
		);
	},
});

export const WorkspacesPage = WorkspacesPageNoDeps.pipe(
	Component.provide([
		MyWorkspaceDetails.layer,
		CreateWorkspace.layer,
		JoinWorkspace.layer,
	]),
);
