import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { MENU_KEYS, stepMenu } from "./appUi.ts";
import { SharePageModal } from "./SharePageModal.ts";
import { ShellApi } from "./ShellApi.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

const MENU_ITEM =
	"flex items-center gap-2 w-full px-2.5 py-[7px] bg-transparent border-none cursor-pointer text-[13px] text-text-2 text-left rounded-lg [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text data-[active]:bg-surface-3 data-[active]:text-text";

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

/** Downloads the page as Markdown, as packages/app does. */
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
	props: Schema.Struct({ workspaceId: Schema.String, pageId: Schema.String }),
	model: Schema.Struct({
		open: Schema.Boolean,
		active: Schema.Number,
		sharing: Schema.Boolean,
	}),
	message: PageMenuMessage,
	restore: false,
	reads: { toasts: { owner: ToastProvider, optional: true } },
}).make({
	init: () => ({ open: false, active: 0, sharing: false }),
	update: ($, message) => {
		const pick = (item: Item) =>
			item === "share"
				? $.evolve({ open: false, sharing: true })
				: $.evolve({ open: false }).run(
						ExportPage.make({
							workspaceId: $.props.workspaceId,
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
					active: stepMenu(key, $.model.active, ITEMS.length),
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
					MENU_KEYS.has(key) ? PageMenuMessage.PressedKey({ key }) : undefined,
				{ preventDefault: true, capture: true },
			),
	],
	view: (h, model) =>
		h.div.children(
			h.div.class("relative").children(
				h.button
					.class(
						"text-[18px] bg-transparent border-none cursor-pointer text-text-3 px-2.5 py-1.5 rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text-2",
					)
					.attr("type", "button")
					.attr("title", "More actions")
					.attr("aria-haspopup", "menu")
					.attr("aria-expanded", String(model.open))
					.on("click", PageMenuMessage.ClickedTrigger())
					.children("⋯"),
				model.open &&
					h.div
						.class("fixed inset-0 z-[99]")
						.on("mousedown", PageMenuMessage.ClickedOutside()),
				model.open &&
					h.div
						.class(
							"absolute right-0 top-[calc(100%+5px)] bg-surface border border-border-mid rounded shadow-[var(--shadow-lg)] min-w-[200px] z-[100] p-1",
						)
						.attr("role", "menu")
						.children(
							ITEMS.map((item, i) =>
								h.button
									.key(item.id)
									.class(MENU_ITEM)
									.attr("type", "button")
									.attr("role", "menuitem")
									.attr("data-active", i === model.active ? "" : undefined)
									.on("mouseenter", PageMenuMessage.HoveredItem({ index: i }))
									.on("click", PageMenuMessage.ClickedItem({ item: item.id }))
									.children(item.label),
							),
						),
			),
			model.sharing &&
				SharePageModal(h, {
					props: { workspaceId: h.props.workspaceId, pageId: h.props.pageId },
					onEmit: { RequestedClose: () => PageMenuMessage.ClosedShare() },
				}),
		),
});

export const PageMenu = PageMenuNoDeps.pipe(
	Component.provide(ExportPage.layer),
);
