import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AdminApi } from "./AdminApi.ts";
import { ApiKeyCreated, ApiKeyScope, ApiKeysTag } from "./adminDomain.ts";
import { KeyRootPages, WorkspaceApiKeys } from "./adminQueries.ts";
import { buttonClass } from "./appUi.ts";

export const ApiKeysMessage = UiSchema.TaggedEnum({
	ChangedName: { value: Schema.String },
	ChangedScope: { value: Schema.String },
	ChangedRoot: { value: Schema.String },
	SubmittedCreate: {},
	SucceededCreate: { key: ApiKeyCreated },
	DismissedCreated: {},
	ClickedCopy: {},
	SucceededCopy: {},
	ExpiredCopied: {},
	AskedRevoke: { id: Schema.String },
	CancelledRevoke: {},
	ConfirmedRevoke: {},
	SucceededRevoke: {},
	Failed: { error: Schema.String },
});

export class CreateApiKey extends Command.Service<CreateApiKey>()(
	"notara/CreateApiKey",
	{
		args: {
			workspaceId: Schema.String,
			name: Schema.String,
			scope: ApiKeyScope,
			// "" = the whole workspace
			rootPageId: Schema.String,
		},
		success: ApiKeysMessage,
		invalidates: () => [ApiKeysTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId, name, scope, rootPageId }) =>
				admin
					.createApiKey(workspaceId, {
						name,
						scope,
						rootPageId: rootPageId === "" ? null : rootPageId,
					})
					.pipe(
						Effect.match({
							onSuccess: (key) => ApiKeysMessage.SucceededCreate({ key }),
							onFailure: (e) => ApiKeysMessage.Failed({ error: e.message }),
						}),
					);
		}),
	);
}

export class RevokeApiKey extends Command.Service<RevokeApiKey>()(
	"notara/RevokeApiKey",
	{
		args: { workspaceId: Schema.String, id: Schema.String },
		success: ApiKeysMessage,
		invalidates: () => [ApiKeysTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId, id }) =>
				admin.revokeApiKey(workspaceId, id).pipe(
					Effect.match({
						onSuccess: () => ApiKeysMessage.SucceededRevoke(),
						onFailure: (e) => ApiKeysMessage.Failed({ error: e.message }),
					}),
				);
		}),
	);
}

export class CopyApiKey extends Command.Service<CopyApiKey>()(
	"notara/CopyApiKey",
	{ args: { text: Schema.String }, success: ApiKeysMessage },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ text }) =>
			Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
				Effect.match({
					onSuccess: () => ApiKeysMessage.SucceededCopy(),
					onFailure: () =>
						ApiKeysMessage.Failed({ error: "Could not copy the key" }),
				}),
			),
		),
	);
}

export class ExpireKeyCopied extends Command.Service<ExpireKeyCopied>()(
	"notara/ExpireKeyCopied",
	{ success: ApiKeysMessage },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			Effect.sleep("2 seconds").pipe(Effect.as(ApiKeysMessage.ExpiredCopied())),
		),
	);
}

const decodeScope = Schema.decodeUnknownSync(ApiKeyScope);

// The app's settings markup (components/ApiKeysPanel.tsx).
const SECTION_TITLE =
	"text-[11.5px] font-semibold mb-2.5 text-text-3 uppercase tracking-[0.06em]";
const FIELD_BASE =
	"px-2.5 py-[7px] border border-border rounded-lg text-[12px] bg-surface-2 text-text outline-none";
const BADGE =
	"text-[11px] uppercase tracking-[0.06em] font-semibold rounded px-1.5 py-0.5 bg-surface-3 text-text-3";

const date = (iso: string) => new Date(iso).toLocaleDateString();

export const ApiKeysPanelNoDeps = Html.component({
	name: "ApiKeysPanel",
	props: Schema.Struct({ workspaceId: Schema.String }),
	model: Schema.Struct({
		name: Schema.String,
		// Read is the safer of the two, so it is what you get without choosing.
		scope: ApiKeyScope,
		root: Schema.String,
		creating: Schema.Boolean,
		// The only time the raw key exists client side: shown once, then dropped.
		created: Schema.NullOr(ApiKeyCreated),
		copied: Schema.Boolean,
		revoking: Schema.NullOr(Schema.String),
		error: Schema.NullOr(Schema.String),
	}),
	message: ApiKeysMessage,
	queries: {
		keys: {
			query: WorkspaceApiKeys,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
		pages: {
			query: KeyRootPages,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
	restore: false,
}).make({
	init: () => ({
		name: "",
		scope: "read",
		root: "",
		creating: false,
		created: null,
		copied: false,
		revoking: null,
		error: null,
	}),
	update: {
		ChangedName: ($, { value }) => $.evolve({ name: value }),
		ChangedScope: ($, { value }) => $.evolve({ scope: decodeScope(value) }),
		ChangedRoot: ($, { value }) => $.evolve({ root: value }),
		SubmittedCreate: ($) => {
			const name = $.model.name.trim();
			return name === "" || $.model.creating
				? $.model
				: $.evolve({ creating: true, error: null }).run(
						CreateApiKey.make({
							workspaceId: $.props.workspaceId,
							name,
							scope: $.model.scope,
							rootPageId: $.model.root,
						}),
					);
		},
		SucceededCreate: ($, { key }) =>
			$.set({
				name: "",
				scope: "read",
				root: "",
				creating: false,
				created: key,
				copied: false,
				revoking: null,
				error: null,
			}),
		DismissedCreated: ($) => $.evolve({ created: null }),
		ClickedCopy: ($) =>
			$.model.created === null
				? $.model
				: $.run(CopyApiKey.make({ text: $.model.created.rawKey })),
		SucceededCopy: ($) =>
			$.evolve({ copied: true }).run(ExpireKeyCopied.make()),
		ExpiredCopied: ($) => $.evolve({ copied: false }),
		AskedRevoke: ($, { id }) => $.evolve({ revoking: id }),
		CancelledRevoke: ($) => $.evolve({ revoking: null }),
		ConfirmedRevoke: ($) =>
			$.model.revoking === null
				? $.model
				: $.evolve({ revoking: null }).run(
						RevokeApiKey.make({
							workspaceId: $.props.workspaceId,
							id: $.model.revoking,
						}),
					),
		SucceededRevoke: ($) => $.model,
		Failed: ($, { error }) => $.evolve({ creating: false, error }),
	},
	view: (h, model) => {
		const pages = AsyncResult.isSuccess(h.queries.pages)
			? h.queries.pages.value
			: [];
		return h.div.children(
			h.p
				.class("text-[13.5px] text-text-2 leading-relaxed mb-4")
				.children(
					"Use API keys to automate Notara from scripts, CI pipelines, or any HTTP client. Keys authenticate as you and reach every workspace you belong to — a read key can only read, a write key can do anything you can. A key limited to a page reaches only that page and what is below it. ",
					h.a
						.class("text-accent no-underline font-medium hover:opacity-75")
						.attr("href", "/docs")
						.attr("target", "_blank")
						.attr("rel", "noopener noreferrer")
						.children("API docs ↗"),
				),
			model.error !== null &&
				h.p.class("auth-error").attr("role", "alert").children(model.error),
			model.created !== null &&
				h.div
					.class(
						"bg-[rgba(22,163,74,0.06)] border border-[rgba(22,163,74,0.25)] rounded p-3.5 mb-4",
					)
					.attr("role", "status")
					.children(
						h.div
							.class("flex items-center justify-between mb-2.5")
							.children(
								h.span
									.class("text-[13px] font-semibold text-success")
									.children(
										"✓ Key created — copy it now, it won't be shown again",
									),
								h.button
									.class(
										"bg-transparent border-none cursor-pointer text-text-3 text-sm px-0.5",
									)
									.attr("type", "button")
									.attr("aria-label", "Dismiss")
									.on("click", ApiKeysMessage.DismissedCreated())
									.children("✕"),
							),
						h.div.class("flex gap-2 items-center").children(
							h.code
								.class(
									"flex-1 [font-family:var(--font-mono)] text-[12.5px] bg-surface-2 border border-border rounded-lg px-2.5 py-[7px] text-text overflow-hidden text-ellipsis whitespace-nowrap block",
								)
								.children(model.created.rawKey),
							h.button
								.class(buttonClass.primary)
								.attr("type", "button")
								.on("click", ApiKeysMessage.ClickedCopy())
								.children(model.copied ? "Copied!" : "Copy"),
						),
					),
			h.section.class("mb-5").children(
				h.h3.class(SECTION_TITLE).children("New key"),
				h.form
					.class("flex gap-1.5")
					.attr("aria-label", "New API key")
					.on("submit", ApiKeysMessage.SubmittedCreate())
					.children(
						h.input
							.class(`flex-1 ${FIELD_BASE} [font-family:var(--font-mono)]`)
							.attr("type", "text")
							.attr("name", "api-key-name")
							.attr("aria-label", "Key name")
							.attr("placeholder", "Key name (e.g. CI pipeline)")
							.attr("maxlength", "64")
							.value(model.name)
							.on("input", ({ value }) =>
								ApiKeysMessage.ChangedName({ value }),
							),
						h.select
							.class(FIELD_BASE)
							.attr("name", "api-key-scope")
							.attr("aria-label", "Key scope")
							.value(model.scope)
							.on("change", ({ value }) =>
								ApiKeysMessage.ChangedScope({ value }),
							)
							.children(
								h.option.attr("value", "read").children("Read only"),
								h.option.attr("value", "write").children("Read and write"),
							),
						h.select
							.class(`${FIELD_BASE} max-w-[160px]`)
							.attr("name", "api-key-root")
							.attr("aria-label", "Key root page")
							.value(model.root)
							.on("change", ({ value }) =>
								ApiKeysMessage.ChangedRoot({ value }),
							)
							.children(
								h.option.attr("value", "").children("Whole workspace"),
								pages.map((p) =>
									h.option
										.key(p.id)
										.attr("value", p.id)
										.children(p.title || "Untitled"),
								),
							),
						h.button
							.class(buttonClass.primary)
							.attr("type", "submit")
							.attr(
								"disabled",
								model.creating || model.name.trim() === "" ? "" : undefined,
							)
							.children(model.creating ? "Creating…" : "Create"),
					),
			),
			h.section.class("mb-5").children(
				h.h3.class(SECTION_TITLE).children("Active keys"),
				AsyncResult.match(h.queries.keys, {
					onInitial: () =>
						h.p
							.class("text-text-3 text-sm")
							.attr("aria-busy", "true")
							.children("Loading…"),
					onFailure: () =>
						h.p
							.class("auth-error")
							.attr("role", "alert")
							.children("Could not load API keys"),
					onSuccess: ({ value }) =>
						value.length === 0
							? h.div
									.class(
										"flex flex-col items-center text-center px-4 pt-7 pb-3 [animation:empty-state-in_0.4s_var(--ease-spring)]",
									)
									.children(
										h.div
											.class(
												"mb-4 [filter:drop-shadow(0_4px_12px_rgba(43,77,255,0.12))]",
											)
											.attr("aria-hidden", "true")
											.children(
												h.svg
													.attrs({
														width: "56",
														height: "56",
														viewBox: "0 0 56 56",
														fill: "none",
													})
													.children(
														h.rect.attrs({
															x: "4",
															y: "4",
															width: "48",
															height: "48",
															rx: "14",
															fill: "#E7EBFF",
														}),
														h.circle.attrs({
															cx: "22",
															cy: "24",
															r: "8",
															stroke: "#2B4DFF",
															"stroke-width": "2",
															fill: "none",
														}),
														h.circle.attrs({
															cx: "22",
															cy: "24",
															r: "3",
															fill: "#2B4DFF",
															opacity: "0.3",
														}),
														h.path.attrs({
															d: "M28 30l10 10",
															stroke: "#2B4DFF",
															"stroke-width": "2.5",
															"stroke-linecap": "round",
														}),
														h.path.attrs({
															d: "M35 37l3-1.5 1 2.5",
															stroke: "#2B4DFF",
															"stroke-width": "2",
															"stroke-linecap": "round",
															"stroke-linejoin": "round",
														}),
													),
											),
										h.p
											.class(
												"[font-family:var(--font-title)] text-[17px] font-bold text-text tracking-[-0.02em] mb-1.5",
											)
											.children("No keys yet"),
										h.p
											.class(
												"text-[13.5px] text-text-3 leading-relaxed max-w-[280px]",
											)
											.children(
												"Create a key above to start automating Notara from scripts or CI pipelines.",
											),
									)
							: h.ul.class("list-none m-0 p-0 flex flex-col gap-0.5").children(
									value.map((k) =>
										h.li
											.key(k.id)
											.class(
												"flex flex-col gap-1 px-3.5 py-3 border border-border rounded bg-surface",
											)
											.children(
												h.div
													.class("flex items-center gap-2.5")
													.children(
														h.span
															.class("font-semibold text-sm text-text")
															.children(k.name),
														h.code
															.class(
																"[font-family:var(--font-mono)] text-[12px] bg-surface-3 rounded px-1.5 py-0.5 text-text-3",
															)
															.children(`${k.keyPrefix}…`),
														h.span
															.class(BADGE)
															.children(
																k.scope === "read"
																	? "Read only"
																	: "Read + write",
															),
														k.rootPageId !== null &&
															h.span
																.class(BADGE)
																.children(
																	pages.find((p) => p.id === k.rootPageId)
																		?.title || "One page",
																),
													),
												h.div
													.class("flex items-center justify-between gap-2")
													.children(
														h.span
															.class("text-[12px] text-text-3")
															.children(
																`Created ${date(k.createdAt)}`,
																k.lastUsedAt !== null &&
																	` · Last used ${date(k.lastUsedAt)}`,
															),
														model.revoking === k.id
															? h.span
																	.class("flex items-center gap-1.5")
																	.attr("role", "alert")
																	.children(
																		h.span
																			.class("text-[12px] text-text-2")
																			.children(
																				`Revoke "${k.name}"? Any scripts using it will stop working.`,
																			),
																		h.button
																			.class(buttonClass.danger)
																			.attr("type", "button")
																			.on(
																				"click",
																				ApiKeysMessage.ConfirmedRevoke(),
																			)
																			.children("Confirm revoke"),
																		h.button
																			.class(buttonClass.secondary)
																			.attr("type", "button")
																			.on(
																				"click",
																				ApiKeysMessage.CancelledRevoke(),
																			)
																			.children("Keep"),
																	)
															: h.button
																	.class(buttonClass.danger)
																	.attr("type", "button")
																	.attr("aria-label", `Revoke ${k.name}`)
																	.on(
																		"click",
																		ApiKeysMessage.AskedRevoke({ id: k.id }),
																	)
																	.children("Revoke"),
													),
											),
									),
								),
				}),
			),
		);
	},
});

export const ApiKeysPanel = ApiKeysPanelNoDeps.pipe(
	Component.provide([
		WorkspaceApiKeys.layer,
		KeyRootPages.layer,
		CreateApiKey.layer,
		RevokeApiKey.layer,
		CopyApiKey.layer,
		ExpireKeyCopied.layer,
	]),
);
