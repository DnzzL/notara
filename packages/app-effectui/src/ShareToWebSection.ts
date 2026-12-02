import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AppRoute } from "./routes.ts";
import { ShareApi } from "./ShareApi.ts";
import { PageShareToken, ShareTag } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

// The switch that puts a page on the open web. It sits inside the share modal
// (one place answers "who can see this"), and is hidden from anyone who cannot
// manage the page: a switch you cannot move only raises a question.

export const ShareToWebMessage = UiSchema.TaggedEnum({
	ToggledPublic: { enabled: Schema.Boolean },
	ClickedCopy: { url: Schema.String },
	SucceededSetSharing: {},
	FailedSetSharing: { enabled: Schema.Boolean },
	CopiedLink: {},
	ExpiredCopied: {},
});

export class SetSharing extends Command.Service<SetSharing>()(
	"notara/SetSharing",
	{
		args: {
			workspaceId: Schema.String,
			pageId: Schema.String,
			enabled: Schema.Boolean,
		},
		success: ShareToWebMessage,
		invalidates: () => [ShareTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShareApi;
			return ({ workspaceId, pageId, enabled }) =>
				api.setSharing(workspaceId, pageId, enabled).pipe(
					Effect.match({
						onSuccess: () => ShareToWebMessage.SucceededSetSharing(),
						onFailure: () => ShareToWebMessage.FailedSetSharing({ enabled }),
					}),
				);
		}),
	);
}

export class CopyLink extends Command.Service<CopyLink>()("notara/CopyLink", {
	args: { url: Schema.String },
	success: ShareToWebMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ url }) =>
			Effect.promise(() => navigator.clipboard.writeText(url)).pipe(
				Effect.ignore,
				Effect.as(ShareToWebMessage.CopiedLink()),
			),
		),
	);
}

export class WaitBeforeResetCopied extends Command.Service<WaitBeforeResetCopied>()(
	"notara/WaitBeforeResetCopied",
	{ success: ShareToWebMessage, mode: "switch" },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			Effect.sleep("2 seconds").pipe(
				Effect.as(ShareToWebMessage.ExpiredCopied()),
			),
		),
	);
}

/** Built from the browser's origin: the server never needs to know its own. */
export const publicUrl = (origin: string, token: string) =>
	`${origin}${AppRoute.print(AppRoute.Shared({ params: { token } }))}`;

export const ShareToWebSectionNoDeps = Html.component({
	name: "ShareToWebSection",
	props: Schema.Struct({
		workspaceId: Schema.String,
		pageId: Schema.String,
	}),
	model: Schema.Struct({ busy: Schema.Boolean, copied: Schema.Boolean }),
	message: ShareToWebMessage,
	restore: false,
	reads: {
		toasts: { owner: ToastProvider, optional: true },
		ws: WorkspaceContext,
	},
	queries: {
		token: {
			query: PageShareToken,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.pageId,
			}),
		},
	},
}).make({
	init: () => ({ busy: false, copied: false }),
	update: {
		ToggledPublic: ($, { enabled }) =>
			$.model.busy
				? $.model
				: $.evolve({ busy: true }).run(
						SetSharing.make({
							workspaceId: $.props.workspaceId,
							pageId: $.props.pageId,
							enabled,
						}),
					),
		SucceededSetSharing: ($) => $.evolve({ busy: false }),
		FailedSetSharing: ($, { enabled }) =>
			$.evolve({ busy: false }).send(
				ToastProvider,
				ToastMessage.Pushed({
					title: enabled
						? "Couldn't publish this page"
						: "Couldn't unpublish it",
					kind: "error",
				}),
			),
		ClickedCopy: ($, { url }) => $.run(CopyLink.make({ url })),
		CopiedLink: ($) =>
			$.evolve({ copied: true }).run(WaitBeforeResetCopied.make()),
		ExpiredCopied: ($) => $.evolve({ copied: false }),
	},
	view: (h, model) => {
		const token = AsyncResult.isSuccess(h.queries.token)
			? h.queries.token.value
			: null;
		const url = token === null ? null : publicUrl(h.reads.ws.origin, token);
		return h.section.class("mb-5").children(
			h.h3
				.class(
					"text-[11.5px] font-semibold mb-2.5 text-text-3 uppercase tracking-[0.06em]",
				)
				.children("Share to web"),
			h.label
				.class("flex items-center gap-2 text-[13px] text-text-2 cursor-pointer")
				.children(
					kit
						.input(h)
						.attr("type", "checkbox")
						.attr("name", "share-to-web")
						.checked(token !== null)
						.attr("disabled", model.busy ? "" : undefined)
						.on("change", ({ checked }) =>
							ShareToWebMessage.ToggledPublic({ enabled: checked }),
						),
					"Anyone with the link can read this page",
				),
			url !== null &&
				h.div.class("flex gap-2 items-center mt-2.5").children(
					h.code
						.class(
							"flex-1 [font-family:var(--font-mono)] text-[12.5px] bg-surface-2 border border-border rounded-lg px-2.5 py-[7px] text-text overflow-hidden text-ellipsis whitespace-nowrap block",
						)
						.children(url),
					kit
						.button(h, { variant: "primary", size: "sm" })
						.on("click", ShareToWebMessage.ClickedCopy({ url }))
						.children(model.copied ? "Copied!" : "Copy"),
				),
			h.p
				.class("mt-2 text-[12px] text-text-3")
				.children(
					url !== null
						? "Turning this off breaks the link for good — switching it back on makes a new one. Linked pages, tables and views on this page stay private."
						: "The page becomes readable by anyone holding the link, with no account. It stays out of search engines.",
				),
		);
	},
});

export const ShareToWebSection = ShareToWebSectionNoDeps.pipe(
	Component.provide([
		PageShareToken.layer,
		SetSharing.layer,
		CopyLink.layer,
		WaitBeforeResetCopied.layer,
	]),
);
