import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { SharePageModal } from "./SharePageModal.ts";
import { ShellApi } from "./ShellApi.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const Item = Schema.Literals(["share", "export-md", "export-full-md"]);
type Item = typeof Item.Type;
const ITEMS: ReadonlyArray<{ readonly id: Item; readonly label: string }> = [
	{ id: "share", label: "Share…" },
	{ id: "export-md", label: "Export as Markdown" },
	{ id: "export-full-md", label: "Export with databases" },
];

export const PageMenuMessage = UiSchema.TaggedEnum({
	ClickedTrigger: {},
	ClickedOutside: {},
	PressedKey: { key: Schema.String },
	HoveredItem: { index: Schema.Number },
	ClickedItem: { item: Item },
	ClosedShare: {},
	SucceededExport: {},
	FailedExport: { reason: Schema.String },
});

/** Downloads the page as Markdown, as the old front does. */
export class ExportPage extends Command.Service<ExportPage>()(
	"notara/ExportPage",
	{
		args: {
			workspaceId: Schema.String,
			pageId: Schema.String,
			includeDatabases: Schema.Boolean,
		},
		success: PageMenuMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, pageId, includeDatabases }) =>
				api.exportPage(workspaceId, pageId, includeDatabases).pipe(
					Effect.flatMap(({ title, markdown }) =>
						Effect.sync(() => {
							const url = URL.createObjectURL(
								new Blob([markdown], { type: "text/markdown" }),
							);
							const a = document.createElement("a");
							a.href = url;
							a.download = `${title || "page"}.md`;
							document.body.appendChild(a);
							a.click();
							document.body.removeChild(a);
							URL.revokeObjectURL(url);
						}),
					),
					Effect.match({
						onSuccess: () => PageMenuMessage.SucceededExport(),
						onFailure: (e) =>
							PageMenuMessage.FailedExport({ reason: e.message }),
					}),
				);
		}),
	);
}

/** The page's ⋯ menu: share, and Markdown exports. */
export const PageMenuNoDeps = Html.component({
	name: "PageMenu",
	props: Schema.Struct({ pageId: Schema.String }),
	model: Schema.Struct({
		open: Schema.Boolean,
		active: Schema.Number,
		sharing: Schema.Boolean,
	}),
	message: PageMenuMessage,
	restore: false,
	reads: {
		toasts: { owner: ToastProvider, optional: true },
		ws: WorkspaceContext,
	},
}).make({
	init: () => ({ open: false, active: 0, sharing: false }),
	update: ($, message) => {
		const pick = (item: Item) =>
			item === "share"
				? $.evolve({ open: false, sharing: true })
				: $.evolve({ open: false }).run(
						ExportPage.make({
							workspaceId: $.reads.ws.workspace.id,
							pageId: $.props.pageId,
							includeDatabases: item === "export-full-md",
						}),
					);
		return PageMenuMessage.match(message, {
			ClickedTrigger: () => $.evolve({ open: !$.model.open, active: 0 }),
			ClickedOutside: () => $.evolve({ open: false }),
			PressedKey: ({ key }) => {
				if (key === "Escape") return $.evolve({ open: false });
				const item = ITEMS[$.model.active];
				if (key === "Enter")
					return item === undefined ? $.model : pick(item.id);
				return $.evolve({
					active: kit.stepMenu(key, $.model.active, ITEMS.length),
				});
			},
			HoveredItem: ({ index }) => $.evolve({ active: index }),
			ClickedItem: ({ item }) => pick(item),
			ClosedShare: () => $.evolve({ sharing: false }),
			SucceededExport: () => $.model,
			FailedExport: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Export failed: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	subscriptions: ({ model }) => [
		model.open &&
			HtmlSubscription.onDocument(
				"keydown",
				({ key }) =>
					kit.MENU_KEYS.has(key)
						? PageMenuMessage.PressedKey({ key })
						: undefined,
				{ preventDefault: true, capture: true },
			),
	],
	view: (h, model) =>
		h.div.children(
			h.div.class("relative").children(
				kit
					.button(h, { look: "pageMenuTrigger" })
					.attr("title", "More actions")
					.attr("aria-haspopup", "menu")
					.attr("aria-expanded", model.open ? "true" : "false")
					.on("click", PageMenuMessage.ClickedTrigger())
					.children("⋯"),
				model.open &&
					h.div
						.class("fixed inset-0 z-[99]")
						.on("mousedown", PageMenuMessage.ClickedOutside()),
				model.open &&
					kit.menu(h, { look: "pageMenu" }).children(
						ITEMS.map((item, i) =>
							kit
								.menuItem(h, { look: "pageMenu" })
								.key(item.id)
								.attr("role", "menuitem")
								.attr("data-active", i === model.active ? "" : undefined)
								.on("pointerenter", PageMenuMessage.HoveredItem({ index: i }))
								.on("click", PageMenuMessage.ClickedItem({ item: item.id }))
								.children(item.label),
						),
					),
			),
			model.sharing &&
				SharePageModal(h, {
					props: {
						workspaceId: h.reads.ws.workspace.id,
						pageId: h.props.pageId,
					},
					onEmit: { RequestedClose: () => PageMenuMessage.ClosedShare() },
				}),
		),
});

export const PageMenu = PageMenuNoDeps.pipe(
	Component.provide(ExportPage.layer),
);
