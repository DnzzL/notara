import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { buttonClass } from "./appUi.ts";
import { square } from "./authChrome.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { AdminDirectory } from "./queries.ts";

export const AdminMessage = UiSchema.TaggedEnum({
	SelectedTab: { tab: Schema.Literals(["users", "workspaces"]) },
	ClickedDelete: { userId: Schema.String },
	ClickedCancel: {},
	ConfirmedDelete: {},
	SucceededDeleteUser: { userId: Schema.String },
	FailedDeleteUser: { error: Schema.String },
});

export class DeleteUser extends Command.Service<DeleteUser>()(
	"notara/DeleteUser",
	{
		args: { userId: Schema.String },
		success: AdminMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ userId }) =>
				api.deleteUser(userId).pipe(
					Effect.match({
						onSuccess: () => AdminMessage.SucceededDeleteUser({ userId }),
						onFailure: (e) =>
							AdminMessage.FailedDeleteUser({ error: e.message }),
					}),
				);
		}),
	);
}

const date = (iso: string) => new Date(iso).toLocaleDateString();

/**
 * Server administration: every user and workspace of the instance. Whether the
 * viewer may see it is the server's call (403 → "Access denied").
 */
export const AdminPageNoDeps = Html.component({
	name: "AdminPage",
	model: Schema.Struct({
		tab: Schema.Literals(["users", "workspaces"]),
		// Removed rows stay hidden: the query is not refetched after a delete.
		deleted: Schema.Array(Schema.String),
		confirming: Schema.NullOr(Schema.String),
		error: Schema.NullOr(Schema.String),
	}),
	message: AdminMessage,
	queries: { directory: { query: AdminDirectory, args: () => ({}) } },
	restore: false,
}).make({
	init: () => ({ tab: "users", deleted: [], confirming: null, error: null }),
	update: {
		SelectedTab: ($, { tab }) => $.evolve({ tab }),
		ClickedDelete: ($, { userId }) =>
			$.evolve({ confirming: userId, error: null }),
		ClickedCancel: ($) => $.evolve({ confirming: null }),
		ConfirmedDelete: ($) =>
			$.model.confirming === null
				? $.model
				: $.evolve({ confirming: null }).run(
						DeleteUser.make({ userId: $.model.confirming }),
					),
		SucceededDeleteUser: ($, { userId }) =>
			$.evolve({ deleted: [...$.model.deleted, userId] }),
		FailedDeleteUser: ($, { error }) =>
			$.evolve({ error: `Failed to delete user: ${error}` }),
	},
	view: (h, model) =>
		AsyncResult.match(h.queries.directory, {
			onInitial: () => h.div.class("admin-loading").children("Loading…"),
			onFailure: (failure) =>
				// A non-admin is an answer, not a failure to report.
				Option.getOrNull(AsyncResult.error(failure)) === "forbidden"
					? h.div
							.class("admin-forbidden")
							.children(
								h.h2.children("Access denied"),
								h.p.children(
									"Your account is not configured as an admin. Set ",
									h.code.children("ADMIN_EMAILS"),
									" on the server.",
								),
								h.a.attr("href", "/").class("auth-toggle").children("Go home"),
							)
					: h.div
							.class("admin-loading")
							.attr("role", "alert")
							.children("Failed to load admin data"),
			onSuccess: ({ value }) => {
				const users = value.users.filter((u) => !model.deleted.includes(u.id));
				const tab = (id: "users" | "workspaces", label: string, n: number) =>
					h.button
						.attr("type", "button")
						.class(
							model.tab === id ? "admin-tab admin-tab--active" : "admin-tab",
						)
						.on("click", AdminMessage.SelectedTab({ tab: id }))
						.children(`${label} (${n})`);
				return h.div.class("admin-page").children(
					h.header.class("admin-header").children(
						h.div.class("admin-header-inner").children(
							h.div.class("admin-brand").children(
								h.svg
									.attrs({
										width: "18",
										height: "18",
										viewBox: "0 0 20 20",
										fill: "none",
										"aria-hidden": "true",
									})
									.children(
										square(h, "2", "2", "0.9"),
										square(h, "11", "2", "0.5"),
										square(h, "2", "11", "0.5"),
										square(h, "11", "11", "0.25"),
									),
								h.span.children("Notara Admin"),
							),
							h.a
								.attr("href", "/")
								.class(`${buttonClass.secondary} no-underline`)
								.children("← Back to app"),
						),
					),
					h.div.class("admin-content").children(
						model.error !== null &&
							h.p
								.class("auth-error")
								.attr("role", "alert")
								.children(model.error),
						h.div
							.class("admin-tabs")
							.children(
								tab("users", "Users", users.length),
								tab("workspaces", "Workspaces", value.workspaces.length),
							),
						model.tab === "users"
							? h.table.class("admin-table").children(
									h.thead.children(
										h.tr.children(
											h.th.children("Name"),
											h.th.children("Email"),
											h.th.children("Workspaces"),
											h.th.children("Joined"),
											h.th,
										),
									),
									h.tbody.children(
										users.map((u) =>
											h.tr.key(u.id).children(
												h.td.children(u.name || "—"),
												h.td.children(u.email),
												h.td.children(String(u.workspace_count)),
												h.td.children(date(u.createdAt)),
												h.td.children(
													model.confirming === u.id
														? [
																h.button
																	.attr("type", "button")
																	.class(buttonClass.danger)
																	.attr(
																		"aria-label",
																		`Confirm delete ${u.email}`,
																	)
																	.on("click", AdminMessage.ConfirmedDelete())
																	.children("Delete for good"),
																h.button
																	.attr("type", "button")
																	.class(buttonClass.secondary)
																	.on("click", AdminMessage.ClickedCancel())
																	.children("Cancel"),
															]
														: h.button
																.attr("type", "button")
																.class(buttonClass.danger)
																.attr("aria-label", `Delete ${u.email}`)
																.on(
																	"click",
																	AdminMessage.ClickedDelete({ userId: u.id }),
																)
																.children("Delete"),
												),
											),
										),
									),
								)
							: h.table
									.class("admin-table")
									.children(
										h.thead.children(
											h.tr.children(
												h.th.children("Name"),
												h.th.children("Slug"),
												h.th.children("Members"),
												h.th.children("Created"),
											),
										),
										h.tbody.children(
											value.workspaces.map((w) =>
												h.tr
													.key(w.id)
													.children(
														h.td.children(w.name),
														h.td.children(h.code.children(w.slug)),
														h.td.children(String(w.member_count)),
														h.td.children(date(w.created_at)),
													),
											),
										),
									),
					),
				);
			},
		}),
});

export const AdminPage = AdminPageNoDeps.pipe(
	Component.provide(AdminDirectory.layer),
	Component.provide(DeleteUser.layer),
);
