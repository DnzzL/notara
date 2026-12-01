import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { PageSummary } from "./domain.ts";
import { EmojiPicker } from "./EmojiPicker.ts";
import { PageMenu } from "./PageMenu.ts";
import { PagePresence } from "./PresenceAvatars.ts";
import { PagesTag } from "./queries.ts";
import { PagePatch, ShellApi } from "./ShellApi.ts";
import { WorkspaceMembers } from "./shellQueries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

export const PageHeaderMessage = UiSchema.TaggedEnum({
	ClickedTitle: {},
	ChangedTitle: { value: Schema.String },
	PressedTitleKey: { key: Schema.String },
	BlurredTitle: {},
	ClickedIcon: {},
	MeasuredIcon: { top: Schema.Number, left: Schema.Number },
	PickedIcon: { icon: Schema.NullOr(Schema.String) },
	RequestedCloseIconPicker: {},
	ClickedFavorite: {},
	SucceededSavePage: {},
	FailedSavePage: { reason: Schema.String },
});

/** Rename, icon and favorite: the page's own fields. */
export class SavePage extends Command.Service<SavePage>()("notara/SavePage", {
	args: {
		workspaceId: Schema.String,
		pageId: Schema.String,
		patch: PagePatch,
	},
	success: PageHeaderMessage,
	invalidates: () => [PagesTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, pageId, patch }) =>
				api.updatePage(workspaceId, pageId, patch).pipe(
					Effect.match({
						onSuccess: () => PageHeaderMessage.SucceededSavePage(),
						onFailure: (e) =>
							PageHeaderMessage.FailedSavePage({ reason: e.message }),
					}),
				);
		}),
	);
}

const TitleInput = Html.ref("PageHeader.title", "input");
const IconButton = Html.ref("PageHeader.icon", "button");
const silent = () => Component.noop;

// packages/app's IconButton (ghost) classes, merged as tailwind-merge does.
const ICON_BUTTON =
	"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer leading-none whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent text-text-3 hover:bg-surface-3 justify-center aspect-square p-0 pointer-coarse:min-w-11";

/**
 * The page's header row, as in packages/app: icon, title (click to rename),
 * favorite star, who else is here, and the ⋯ menu.
 */
export const PageHeaderNoDeps = Html.component({
	name: "PageHeader",
	props: Schema.Struct({ workspaceId: Schema.String, page: PageSummary }),
	model: Schema.Struct({
		/** The title being typed, or null when not renaming. */
		draft: Schema.NullOr(Schema.String),
		iconPicker: Schema.NullOr(
			Schema.Struct({ top: Schema.Number, left: Schema.Number }),
		),
	}),
	message: PageHeaderMessage,
	restore: false,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	queries: {
		members: {
			query: WorkspaceMembers,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: () => ({ draft: null, iconPicker: null }),
	update: ($, message) => {
		const save = (patch: PagePatch) =>
			SavePage.make({
				workspaceId: $.props.workspaceId,
				pageId: $.props.page.id,
				patch,
			});
		const commit = () => {
			const draft = $.model.draft;
			if (draft === null) return $.model;
			const done = $.evolve({ draft: null });
			return draft === $.props.page.title
				? done
				: done.run(save({ title: draft }));
		};
		return PageHeaderMessage.match(message, {
			ClickedTitle: () =>
				$.evolve({ draft: $.props.page.title }).run(
					HtmlCommand.focus(TitleInput, silent),
				),
			ChangedTitle: ({ value }) => $.evolve({ draft: value }),
			PressedTitleKey: ({ key }) =>
				key === "Enter"
					? commit()
					: key === "Escape"
						? $.evolve({ draft: null })
						: $.model,
			BlurredTitle: commit,
			ClickedIcon: () =>
				$.run(
					HtmlCommand.measure(IconButton, (rect) =>
						Option.match(rect, {
							onNone: () => PageHeaderMessage.RequestedCloseIconPicker(),
							onSome: (r) =>
								PageHeaderMessage.MeasuredIcon({
									top: r.top + r.height + 4,
									left: r.left,
								}),
						}),
					),
				),
			MeasuredIcon: (at) => $.evolve({ iconPicker: at }),
			PickedIcon: ({ icon }) =>
				$.evolve({ iconPicker: null }).run(save({ icon })),
			RequestedCloseIconPicker: () => $.evolve({ iconPicker: null }),
			ClickedFavorite: () =>
				$.run(save({ isFavorite: !$.props.page.isFavorite })),
			SucceededSavePage: () => $.model,
			FailedSavePage: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Failed to update page: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const { page, workspaceId } = h.props;
		// The line is a nicety: an unknown editor or a failed lookup shows none.
		const who = page.updatedByKeyName
			? `${page.updatedByKeyName} (API key)`
			: page.updatedBy && AsyncResult.isSuccess(h.queries.members)
				? h.queries.members.value.find((m) => m.userId === page.updatedBy)?.name
				: undefined;
		return h.div.class("flex items-center gap-2.5 mb-7").children(
			h.button
				.class(`${ICON_BUTTON} hover:text-text w-[38px] h-[38px] text-[2.4em]`)
				.attr("type", "button")
				.attr("title", "Change icon")
				.ref(IconButton)
				.on("click", PageHeaderMessage.ClickedIcon())
				.children(page.icon || "📄"),
			model.draft !== null
				? h.input
						.attr("type", "text")
						.attr("name", "page-title")
						.attr("aria-label", "Page title")
						.class(
							"[font-family:var(--font-title)] text-[2.4em] font-bold border-2 border-accent rounded-lg outline-none w-full px-2 py-1 text-text bg-surface-2 tracking-[-0.025em] leading-[1.22]",
						)
						.attr("placeholder", "Page title...")
						.ref(TitleInput)
						.value(model.draft)
						.on("input", ({ value }) =>
							PageHeaderMessage.ChangedTitle({ value }),
						)
						.on("keydown", ({ key }) =>
							key === "Enter" || key === "Escape"
								? PageHeaderMessage.PressedTitleKey({ key })
								: undefined,
						)
						.on("blur", PageHeaderMessage.BlurredTitle())
				: h.h1
						.class(
							"[font-family:var(--font-title)] text-[2.4em] font-bold border-none outline-none w-full text-text bg-transparent tracking-[-0.025em] leading-[1.22] placeholder:text-text-3 hover:bg-[rgba(0,0,0,0.015)] hover:rounded",
						)
						.style({ cursor: "pointer" })
						.on("click", PageHeaderMessage.ClickedTitle())
						.children(page.title || "Untitled"),
			h.button
				.class(`${ICON_BUTTON} w-7 h-7 text-[20px] hover:text-star`)
				.attr("type", "button")
				.attr("title", page.isFavorite ? "Unfavorite" : "Add to favorites")
				.on("click", PageHeaderMessage.ClickedFavorite())
				.children(page.isFavorite ? "★" : "☆"),
			who &&
				h.span
					.class("min-w-0 shrink max-w-[30%] truncate text-[12px] text-text-3")
					.attr("title", `Edited by ${who}`)
					.children(`Edited by ${who}`),
			PagePresence(h, {
				key: page.id,
				props: { workspaceId, pageId: page.id },
			}),
			PageMenu(h, { key: page.id, props: { workspaceId, pageId: page.id } }),
			model.iconPicker !== null &&
				EmojiPicker(h, {
					props: model.iconPicker,
					onEmit: {
						Picked: ({ emoji }) =>
							PageHeaderMessage.PickedIcon({ icon: emoji }),
						RequestedClose: () => PageHeaderMessage.RequestedCloseIconPicker(),
					},
				}),
		);
	},
});

export const PageHeader = PageHeaderNoDeps.pipe(
	Component.provide([SavePage.layer, WorkspaceMembers.layer]),
);
