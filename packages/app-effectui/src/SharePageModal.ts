import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { capture } from "#analytics";
import { CurrentUser } from "./adminQueries.ts";
import { buttonClass, modal } from "./appUi.ts";
import {
	type AclEntry,
	AclRelation,
	AclWrite,
	ShareApi,
	Subject,
} from "./ShareApi.ts";
import { ShareToWebSection } from "./ShareToWebSection.ts";
import {
	AclTag,
	CanManagePage,
	PageAcl,
	WorkspaceMembers,
} from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

const RELATIONS: ReadonlyArray<AclRelation> = ["viewer", "editor", "owner"];
const WorkspaceAccess = Schema.Literals(["off", "viewer", "editor", "owner"]);

export const SharePageMessage = UiSchema.TaggedEnum({
	ClickedTogglePicker: {},
	ClickedGrant: { userId: Schema.String, relation: AclRelation },
	ChangedRelation: { subject: Subject, relation: AclRelation },
	ClickedRemove: { subject: Subject },
	ChangedWorkspaceAccess: { access: WorkspaceAccess },
	ClickedClose: {},
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String, stale: Schema.Boolean },
});

export const SharePageEvents = UiSchema.TaggedEnum({ RequestedClose: {} });

/** One ACL write, checked against the revision the modal shows. */
export class WritePermissions extends Command.Service<WritePermissions>()(
	"notara/WritePermissions",
	{
		args: {
			workspaceId: Schema.String,
			pageId: Schema.String,
			revision: Schema.String,
			write: AclWrite,
		},
		success: SharePageMessage,
		invalidates: () => [AclTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShareApi;
			return ({ workspaceId, pageId, revision, write }) =>
				api.writePermissions(workspaceId, pageId, revision, write).pipe(
					Effect.match({
						onSuccess: () => SharePageMessage.SucceededWrite(),
						onFailure: (e) =>
							SharePageMessage.FailedWrite({
								reason: e.message,
								stale: e.stale,
							}),
					}),
				);
		}),
	);
}

/** The `page_shared` funnel event, as packages/app sends it. */
export class CapturePageShared extends Command.Service<CapturePageShared>()(
	"notara/CapturePageShared",
	{ args: { relation: AclRelation } },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ relation }) =>
			Effect.sync(() => capture("page_shared", { relation })),
		),
	);
}

const subjectKey = (s: Subject) =>
	s.type === "user"
		? `user:${s.id}`
		: s.type === "workspace"
			? `workspace:${s.id}#${s.relation}`
			: "public";

const isUser = (
	e: AclEntry,
): e is AclEntry & { readonly subject: { type: "user"; id: string } } =>
	e.subject.type === "user";

const H3 =
	"text-[11.5px] font-semibold text-text-3 uppercase tracking-[0.06em]";
const AVATAR =
	"w-[30px] h-[30px] rounded-full bg-accent-dim border border-[var(--accent-glow)] flex items-center justify-center text-[13px] font-semibold shrink-0 text-accent-2";
const SELECT =
	"px-1.5 py-1 border border-border rounded text-[12px] bg-surface-2 text-text-2";

/** Who can see a page: grants to people, the workspace, and the web. */
export const SharePageModalNoDeps = Html.component({
	name: "SharePageModal",
	props: Schema.Struct({ workspaceId: Schema.String, pageId: Schema.String }),
	model: Schema.Struct({ pickerOpen: Schema.Boolean, pending: Schema.Boolean }),
	message: SharePageMessage,
	events: SharePageEvents,
	restore: false,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	queries: {
		acl: {
			query: PageAcl,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.pageId,
			}),
		},
		members: {
			query: WorkspaceMembers,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
		canManage: {
			query: CanManagePage,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.pageId,
			}),
		},
		me: { query: CurrentUser, args: () => ({}) },
	},
}).make({
	init: () => ({ pickerOpen: false, pending: false }),
	update: ($, message) => {
		const acl = $.queries.acl;
		const write = (w: AclWrite) =>
			$.evolve({ pending: true }).run(
				WritePermissions.make({
					workspaceId: $.props.workspaceId,
					pageId: $.props.pageId,
					revision: AsyncResult.isSuccess(acl) ? acl.value.revision : "",
					write: w,
				}),
			);
		// Writes wait for the ACL (its revision) and for the previous write.
		const ready = AsyncResult.isSuccess(acl) && !$.model.pending;
		const workspace = {
			type: "workspace" as const,
			id: $.props.workspaceId,
			relation: "member" as const,
		};
		return SharePageMessage.match(message, {
			ClickedTogglePicker: () => $.evolve({ pickerOpen: !$.model.pickerOpen }),
			ClickedGrant: ({ userId, relation }) =>
				!ready
					? $.model
					: write({
							set: [{ subject: { type: "user", id: userId }, relation }],
							remove: [],
						}).run(CapturePageShared.make({ relation })),
			ChangedRelation: ({ subject, relation }) =>
				!ready ? $.model : write({ set: [{ subject, relation }], remove: [] }),
			ClickedRemove: ({ subject }) =>
				!ready ? $.model : write({ set: [], remove: [{ subject }] }),
			ChangedWorkspaceAccess: ({ access }) =>
				!ready
					? $.model
					: access === "off"
						? write({ set: [], remove: [{ subject: workspace }] })
						: write({
								set: [{ subject: workspace, relation: access }],
								remove: [],
							}),
			ClickedClose: () => $.emit(SharePageEvents.RequestedClose()),
			SucceededWrite: () => $.evolve({ pending: false, pickerOpen: false }),
			// The ACL query refetches either way: a stale write retried on fresh data.
			FailedWrite: ({ reason, stale }) =>
				$.evolve({ pending: false, pickerOpen: false }).send(
					ToastProvider,
					stale
						? ToastMessage.Pushed({
								title:
									"Sharing was changed elsewhere. Refreshed — please retry.",
								kind: "warning",
							})
						: ToastMessage.Pushed({
								title: `Failed: ${reason}`,
								kind: "error",
							}),
				),
		});
	},
	view: (h, model) => {
		const { workspaceId, pageId } = h.props;
		const close = SharePageMessage.ClickedClose();
		const body = (() => {
			const { acl, members, canManage } = h.queries;
			if (!AsyncResult.isSuccess(acl))
				return AsyncResult.isFailure(acl)
					? h.p.attr("role", "alert").children("Couldn't load permissions.")
					: h.p.attr("aria-busy", "true").children("Loading…");
			const perms = acl.value;
			const people = AsyncResult.isSuccess(members) ? members.value : [];
			const manage = AsyncResult.isSuccess(canManage) && canManage.value;
			const me = AsyncResult.isSuccess(h.queries.me)
				? h.queries.me.value
				: null;
			const byId = new Map(people.map((m) => [m.userId, m]));
			const direct = perms.direct.filter(isUser);
			const granted = new Set(direct.map((e) => e.subject.id));
			const workspaceEntry = perms.direct.find(
				(e) => e.subject.type === "workspace" && e.subject.id === workspaceId,
			);
			const locked = direct.length > 0;
			const available = people.filter(
				(m) => !granted.has(m.userId) && m.userId !== me,
			);
			const off = !manage || model.pending;
			return h.div.children(
				h.section
					.class("mb-5")
					.children(
						h.div
							.class("px-3 py-2.5 bg-surface-2 border border-border rounded-lg")
							.children(
								h.p
									.class("m-0 text-[13px] text-text-2")
									.children(
										locked
											? "🔒 This page is restricted to specific people."
											: workspaceEntry
												? `🌐 All workspace members can ${workspaceEntry.relation === "viewer" ? "view" : "edit"} this page.`
												: perms.inheritedFromPageId
													? "↑ Access inherited from a parent page."
													: "🌐 Open to all workspace members (workspace default).",
									),
							),
						!manage &&
							h.p
								.class("mt-2 text-[12px] text-text-3")
								.children("You can view sharing settings but not change them."),
					),
				h.section.class("mb-5").children(
					h.div.class("flex justify-between items-center mb-2.5").children(
						h.h3.class(H3).children("People with access"),
						manage &&
							available.length > 0 &&
							h.button
								.class(buttonClass.secondary)
								.attr("type", "button")
								.attr("disabled", model.pending ? "" : undefined)
								.on("click", SharePageMessage.ClickedTogglePicker())
								.children(model.pickerOpen ? "Cancel" : "+ Add member"),
					),
					model.pickerOpen &&
						h.div
							.class(
								"mt-2 border border-border rounded-lg p-1.5 max-h-[240px] overflow-y-auto bg-surface mb-2",
							)
							.children(
								available.map((m) =>
									h.div
										.key(m.userId)
										.class("flex items-center gap-2.5 px-1 py-1.5")
										.children(
											h.span
												.class(AVATAR)
												.children((m.name || m.email)[0]?.toUpperCase()),
											h.div
												.class("flex-1")
												.children(
													h.span
														.class("text-[13.5px] font-medium block text-text")
														.children(m.name || m.email),
													h.span
														.class("text-[11.5px] text-text-3")
														.children(m.email),
												),
											h.div.class("flex gap-1 ml-auto").children(
												RELATIONS.map((r) =>
													h.button
														.key(r)
														.class(
															"px-2 py-1 border border-border rounded text-[11px] cursor-pointer bg-surface-2 text-text-2 hover:bg-surface-3 disabled:opacity-50",
														)
														.attr("type", "button")
														.attr("disabled", model.pending ? "" : undefined)
														.on(
															"click",
															SharePageMessage.ClickedGrant({
																userId: m.userId,
																relation: r,
															}),
														)
														.children(r),
												),
											),
										),
								),
								available.length === 0 &&
									h.p
										.class("px-2 py-2 text-[12px] text-text-3")
										.children("No more members to add."),
							),
					h.ul.class("list-none p-0 m-0 flex flex-col gap-1").children(
						direct.map((e) => {
							const member = byId.get(e.subject.id);
							const label = member ? member.name || member.email : e.subject.id;
							return h.li
								.key(subjectKey(e.subject))
								.class("flex items-center gap-2.5 py-[7px] px-1")
								.children(
									h.span.class(AVATAR).children(label[0]?.toUpperCase()),
									h.div
										.class("flex-1")
										.children(
											h.span
												.class("text-[13.5px] font-medium block text-text")
												.children(label),
											h.span
												.class("text-[11.5px] text-text-3")
												.children(member?.email ?? ""),
										),
									h.select
										.attr("name", "member-access")
										.attr("aria-label", `Access for ${label}`)
										.class(`${SELECT} ml-auto`)
										.value(e.relation)
										.attr("disabled", off ? "" : undefined)
										.on("change", ({ value }) =>
											Schema.is(AclRelation)(value)
												? SharePageMessage.ChangedRelation({
														subject: e.subject,
														relation: value,
													})
												: undefined,
										)
										.children(
											RELATIONS.map((r) =>
												h.option.key(r).attr("value", r).children(r),
											),
										),
									manage &&
										h.button
											.class(
												"bg-transparent border-none text-text-3 cursor-pointer text-[12px] p-1 rounded transition-all duration-[var(--t)] ease-[var(--ease)] hover:text-danger hover:bg-danger-dim disabled:opacity-50",
											)
											.attr("type", "button")
											.attr("aria-label", `Remove ${label}`)
											.attr("disabled", model.pending ? "" : undefined)
											.on(
												"click",
												SharePageMessage.ClickedRemove({ subject: e.subject }),
											)
											.children("✕"),
								);
						}),
						direct.length === 0 &&
							h.li
								.class("px-1 py-2 text-[12px] text-text-3 list-none")
								.children("No individual access grants yet."),
					),
				),
				perms.inheritedFromPageId !== null &&
					perms.inherited.length > 0 &&
					h.section.class("mb-5").children(
						h.h3.class(`${H3} mb-2.5`).children("Inherited from parent"),
						h.ul.class("list-none p-0 m-0 flex flex-col gap-1").children(
							perms.inherited.map((e) =>
								h.li
									.key(subjectKey(e.subject))
									.class("flex items-center gap-2.5 py-[7px] px-1")
									.children(
										h.div
											.class("flex-1")
											.children(
												h.span
													.class("text-[13.5px] font-medium block text-text")
													.children(
														e.subject.type === "user"
															? (byId.get(e.subject.id)?.name ??
																	byId.get(e.subject.id)?.email ??
																	e.subject.id)
															: e.subject.type === "workspace"
																? "All workspace members"
																: "Anyone with link",
													),
												h.span
													.class("text-[11.5px] text-text-3 capitalize")
													.children(`${e.relation} (inherited)`),
											),
									),
							),
						),
					),
				manage &&
					ShareToWebSection(h, {
						props: {
							workspaceId,
							pageId,
							origin: globalThis.location?.origin ?? "",
						},
					}),
				h.section.class("mb-5").children(
					h.h3.class(`${H3} mb-2.5`).children("Workspace access"),
					h.label
						.class(
							"flex items-center gap-2 text-[13px] text-text-2 cursor-pointer",
						)
						.children(
							"Workspace members can:",
							h.select
								.attr("name", "workspace-access")
								.class(SELECT)
								.value(workspaceEntry?.relation ?? "off")
								.attr("disabled", off ? "" : undefined)
								.on("change", ({ value }) =>
									Schema.is(WorkspaceAccess)(value)
										? SharePageMessage.ChangedWorkspaceAccess({ access: value })
										: undefined,
								)
								.children(
									h.option.attr("value", "off").children("No explicit grant"),
									h.option.attr("value", "viewer").children("View"),
									h.option.attr("value", "editor").children("Edit"),
									h.option.attr("value", "owner").children("Full access"),
								),
						),
					!locked &&
						workspaceEntry === undefined &&
						h.p
							.class("mt-2 text-[12px] text-text-3")
							.children(
								"With no grants set, the page falls back to workspace defaults.",
							),
				),
			);
		})();
		return modal(h, { title: "Share page", onClose: close }, body);
	},
});

export const SharePageModal = SharePageModalNoDeps.pipe(
	Component.provide([
		PageAcl.layer,
		WorkspaceMembers.layer,
		CanManagePage.layer,
		CurrentUser.layer,
		WritePermissions.layer,
		CapturePageShared.layer,
	]),
);
