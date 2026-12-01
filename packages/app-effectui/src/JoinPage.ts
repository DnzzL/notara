import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AdminApi } from "./AdminApi.ts";
import { WorkspacesTag } from "./adminDomain.ts";
import { authCard } from "./authChrome.ts";
import { AppRoute } from "./routes.ts";

export const JoinMessage = UiSchema.TaggedEnum({
	SucceededJoin: { slug: Schema.String },
	FailedJoin: {},
});

// `/join/:token`: the invitee is already signed in (App gates the route), so
// the page joins on mount and moves on to the workspace.
export class JoinByToken extends Command.Service<JoinByToken>()(
	"notara/JoinByToken",
	{
		args: { token: Schema.String },
		success: JoinMessage,
		// The workspace list changed: the next screen must see the new one.
		invalidates: () => [WorkspacesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ token }) =>
				admin.joinWorkspace(token).pipe(
					Effect.match({
						// The server's message is not shown: an invalid token is the
						// only failure mode and its text says nothing more.
						onSuccess: (w) => JoinMessage.SucceededJoin({ slug: w.slug }),
						onFailure: () => JoinMessage.FailedJoin(),
					}),
				);
		}),
	);
}

export const JoinPageNoDeps = Html.component({
	name: "JoinPage",
	props: Schema.Struct({ token: Schema.String }),
	model: Schema.Struct({ failed: Schema.Boolean }),
	message: JoinMessage,
	restore: false,
}).make({
	init: ($) =>
		$.set({ failed: false }).run(JoinByToken.make({ token: $.props.token })),
	update: {
		SucceededJoin: ($, { slug }) =>
			$.model.failed
				? $.model
				: $.run(
						Router.replace(
							AppRoute,
							AppRoute.Workspace({ params: { slug } }),
						).pipe(Command.asNoop),
					),
		FailedJoin: ($) => $.evolve({ failed: true }),
	},
	view: (h, model) =>
		model.failed
			? authCard(
					h,
					h.div
						.class("auth-heading")
						.children(
							h.h1.children("Invalid invite link"),
							h.p
								.class("auth-subheading")
								.attr("role", "alert")
								.children(
									"This invite link is not valid, or it has been replaced by a newer one.",
								),
						),
					h.p
						.class("auth-footer")
						.children(
							h.a
								.class("auth-toggle")
								.attr("href", AppRoute.print(AppRoute.Workspaces()))
								.children("Go to your workspaces"),
						),
				)
			: h.p.attr("aria-busy", "true").children("Joining workspace…"),
});

export const JoinPage = JoinPageNoDeps.pipe(
	Component.provide(JoinByToken.layer),
);
