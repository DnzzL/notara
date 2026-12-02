import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AdminApi } from "./AdminApi.ts";
import { MembersTag } from "./adminDomain.ts";
import { WorkspaceMembers } from "./adminQueries.ts";
import { failureLabel } from "./failure.ts";
import type { NotaraApiError } from "./NotaraApi.ts";
import { SessionProvider } from "./SessionProvider.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

export const MembersMessage = UiSchema.TaggedEnum({
	ChangedEmail: { value: Schema.String },
	SubmittedInvite: {},
	SucceededInvite: {},
	FailedInvite: { error: Schema.String },
	ClickedCopy: {},
	SucceededCopy: {},
	ExpiredCopied: {},
	ClickedRegenerate: {},
	SucceededRegenerate: { token: Schema.String },
	ClickedRemove: { userId: Schema.String },
	// The list refetches through the invalidation: nothing else to record.
	SucceededRemove: {},
	FailedAction: { error: Schema.String },
});

// The app's settings markup (routes/settings.$workspaceSlug.tsx, WorkspaceSettingsModal.tsx).
const SECTION_TITLE =
	"text-[11.5px] font-semibold mb-2.5 text-text-3 uppercase tracking-[0.06em]";

export const inviteUrl = (origin: string, token: string | null) =>
	token === null || token === "" ? "" : `${origin}/join/${token}`;

const failed = (e: NotaraApiError) =>
	MembersMessage.FailedAction({ error: e.message });

export class InviteByEmail extends Command.Service<InviteByEmail>()(
	"notara/InviteByEmail",
	{
		args: { workspaceId: Schema.String, email: Schema.String },
		success: MembersMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId, email }) =>
				admin.inviteByEmail(workspaceId, email).pipe(
					Effect.match({
						onSuccess: () => MembersMessage.SucceededInvite(),
						onFailure: (e) => MembersMessage.FailedInvite({ error: e.message }),
					}),
				);
		}),
	);
}

export class CopyInviteLink extends Command.Service<CopyInviteLink>()(
	"notara/CopyInviteLink",
	{ args: { url: Schema.String }, success: MembersMessage },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ url }) =>
			Effect.tryPromise(() => navigator.clipboard.writeText(url)).pipe(
				Effect.match({
					onSuccess: () => MembersMessage.SucceededCopy(),
					onFailure: () =>
						MembersMessage.FailedAction({ error: "Could not copy the link" }),
				}),
			),
		),
	);
}

export class ExpireCopied extends Command.Service<ExpireCopied>()(
	"notara/ExpireCopied",
	{ success: MembersMessage },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			Effect.sleep("2 seconds").pipe(Effect.as(MembersMessage.ExpiredCopied())),
		),
	);
}

export class RegenerateInviteLink extends Command.Service<RegenerateInviteLink>()(
	"notara/RegenerateInviteLink",
	{
		args: { workspaceId: Schema.String },
		success: MembersMessage,
		invalidates: () => [MembersTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId }) =>
				admin.regenerateInviteLink(workspaceId).pipe(
					Effect.match({
						onSuccess: (token) => MembersMessage.SucceededRegenerate({ token }),
						onFailure: failed,
					}),
				);
		}),
	);
}

export class RemoveMember extends Command.Service<RemoveMember>()(
	"notara/RemoveMember",
	{
		args: { workspaceId: Schema.String, userId: Schema.String },
		success: MembersMessage,
		invalidates: () => [MembersTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId, userId }) =>
				admin.removeMember(workspaceId, userId).pipe(
					Effect.match({
						onSuccess: () => MembersMessage.SucceededRemove(),
						onFailure: failed,
					}),
				);
		}),
	);
}

// Invite + member list of one workspace. Owners get the invite tools and the
// remove buttons; the viewer's own row never has one (read from the session).
export const MembersPanelNoDeps = Html.component({
	name: "MembersPanel",
	props: Schema.Struct({
		workspaceId: Schema.String,
		// Where invite links point: window.location.origin in the app.
	}),
	model: Schema.Struct({
		email: Schema.String,
		invite: Schema.Literals(["idle", "sending", "sent"]),
		copied: Schema.Boolean,
		// A regenerated link replaces the one the workspace came with.
		token: Schema.NullOr(Schema.String),
		error: Schema.NullOr(Schema.String),
	}),
	message: MembersMessage,
	reads: { session: SessionProvider, ws: WorkspaceContext },
	queries: {
		members: {
			query: WorkspaceMembers,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
	restore: false,
}).make({
	init: () => ({
		email: "",
		invite: "idle",
		copied: false,
		token: null,
		error: null,
	}),
	update: {
		ChangedEmail: ($, { value }) => $.evolve({ email: value }),
		SubmittedInvite: ($) =>
			$.model.email === "" || $.model.invite === "sending"
				? $.model
				: $.evolve({ invite: "sending", error: null }).run(
						InviteByEmail.make({
							workspaceId: $.props.workspaceId,
							email: $.model.email,
						}),
					),
		SucceededInvite: ($) => $.evolve({ invite: "sent", email: "" }),
		FailedInvite: ($, { error }) => $.evolve({ invite: "idle", error }),
		ClickedCopy: ($) =>
			$.run(
				CopyInviteLink.make({
					url: inviteUrl(
						$.reads.ws.origin,
						$.model.token ?? $.reads.ws.workspace.inviteToken,
					),
				}),
			),
		SucceededCopy: ($) => $.evolve({ copied: true }).run(ExpireCopied.make()),
		ExpiredCopied: ($) => $.evolve({ copied: false }),
		ClickedRegenerate: ($) =>
			$.run(RegenerateInviteLink.make({ workspaceId: $.props.workspaceId })),
		SucceededRegenerate: ($, { token }) => $.evolve({ token, copied: false }),
		ClickedRemove: ($, { userId }) =>
			$.run(RemoveMember.make({ workspaceId: $.props.workspaceId, userId })),
		SucceededRemove: ($) => $.model,
		FailedAction: ($, { error }) => $.evolve({ error }),
	},
	view: (h, model) => {
		const { workspace, origin, role } = h.reads.ws;
		const isOwner = role === "owner";
		const link = inviteUrl(origin, model.token ?? workspace.inviteToken);
		return h.div.children(
			model.error !== null &&
				h.p.class("auth-error").attr("role", "alert").children(model.error),
			isOwner &&
				h.section.class("mb-5").children(
					h.h3.class(SECTION_TITLE).children("Invite members"),
					h.form
						.class("flex gap-1.5")
						.attr("aria-label", "Invite by email")
						.on("submit", MembersMessage.SubmittedInvite())
						.children(
							kit
								.input(h, { look: "inviteField" })
								.attr("type", "email")
								.attr("name", "invite-email")
								.attr("aria-label", "Email to invite")
								.attr("placeholder", "colleague@example.com")
								.value(model.email)
								.on("input", ({ value }) =>
									MembersMessage.ChangedEmail({ value }),
								),
							kit
								.button(h, { variant: "primary", size: "sm", submit: true })
								.attr("disabled", model.invite === "sending" ? "" : undefined)
								.children(
									model.invite === "sending"
										? "Sending…"
										: model.invite === "sent"
											? "Sent!"
											: "Send invite",
								),
						),
					h.div.class("mt-3.5").children(
						h.h4
							.class(
								"text-[12px] font-semibold text-text-3 uppercase tracking-[0.05em] mb-2",
							)
							.children("Or share invite link"),
						h.div.class("flex gap-1.5").children(
							kit
								.input(h, { look: "inviteField" })
								.attr("type", "text")
								.attr("name", "invite-link")
								.attr("readonly", "")
								.attr("aria-label", "Invite link")
								.value(link),
							kit
								.button(h, { variant: "secondary", size: "sm" })
								.on("click", MembersMessage.ClickedCopy())
								.children(model.copied ? "Copied!" : "Copy"),
							kit
								.button(h, { variant: "secondary", size: "sm" })
								.attr(
									"title",
									"Generate a new link (old link will stop working)",
								)
								.on("click", MembersMessage.ClickedRegenerate())
								.children("Regenerate"),
						),
					),
				),
			h.section.class("mb-5").children(
				h.h3.class(SECTION_TITLE).children("Members"),
				AsyncResult.match(h.queries.members, {
					onInitial: () => h.p.attr("aria-busy", "true").children("Loading…"),
					onFailure: (failure) => {
						const label = failureLabel("Could not load members", failure);
						return h.p
							.class("auth-error")
							.attr("role", "alert")

							.attr("title", label)
							.attr("aria-label", label)
							.children("Could not load members");
					},
					onSuccess: ({ value }) =>
						h.ul.class("list-none p-0 m-0 flex flex-col gap-1").children(
							value.map((m) =>
								h.li
									.key(m.userId)
									.class("flex items-center gap-2.5 py-[7px] px-1")
									.children(
										h.span
											.class(
												"w-[30px] h-[30px] rounded-full bg-accent-dim border border-[var(--accent-glow)] flex items-center justify-center text-[13px] font-semibold shrink-0 text-accent-2",
											)
											.attr("aria-hidden", "true")
											.children((m.name || m.email)[0]?.toUpperCase()),
										h.div
											.class("flex-1")
											.children(
												h.span
													.class("text-[13.5px] font-medium block text-text")
													.children(m.name || m.email),
												h.span
													.class("text-[11.5px] text-text-3 capitalize")
													.children(m.role),
											),
										isOwner &&
											m.role !== "owner" &&
											m.userId !== h.reads.session.userId &&
											kit
												.button(h, { look: "rowRemove" })
												.attr("title", "Remove member")
												.attr("aria-label", `Remove ${m.name || m.email}`)
												.on(
													"click",
													MembersMessage.ClickedRemove({ userId: m.userId }),
												)
												.children("✕"),
									),
							),
						),
				}),
			),
		);
	},
});

export const MembersPanel = MembersPanelNoDeps.pipe(
	Component.provide([
		WorkspaceMembers.layer,
		InviteByEmail.layer,
		CopyInviteLink.layer,
		ExpireCopied.layer,
		RegenerateInviteLink.layer,
		RemoveMember.layer,
	]),
);
