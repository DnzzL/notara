import { Command, Router, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";

export const ChromeMessage = UiSchema.TaggedEnum({
	OpenedSearch: {},
	ToggledSearch: {},
	ClosedSearch: {},
	ChangedFilter: { value: Schema.String },
	WentBack: {},
	WentForward: {},
});

/**
 * The page-tree filter lives here (next to Search) but is applied by the shell.
 * The sidebar owns the search palette: it renders it outside its drawer.
 */
export const ChromeEvents = UiSchema.TaggedEnum({
	FilteredPages: { value: Schema.String },
	OpenedSearch: {},
	ToggledSearch: {},
	ClosedSearch: {},
});

// Same utility classes as packages/app's Sidebar.tsx (same tokens, same Tailwind theme).
const SEARCH_TOP =
	"order-1 sticky top-0 z-[2] bg-sb px-2.5 pt-2.5 pb-[7px] flex flex-col gap-1.5 border-b border-transparent";
const SEARCH_TRIGGER =
	"flex-1 flex items-center justify-between gap-2 px-2.5 py-[7px] border border-border-mid bg-surface rounded cursor-pointer text-[12.5px] text-text-sb-3 transition-[background,border-color,color] duration-[var(--t)] ease-[var(--ease)] hover:border-text hover:text-text-sb-2 [&_kbd]:font-[var(--font-mono)] [&_kbd]:text-[10px] [&_kbd]:text-text-sb-3 [&_kbd]:bg-surface-3 [&_kbd]:border [&_kbd]:border-border [&_kbd]:rounded-sm [&_kbd]:px-[5px] [&_kbd]:py-px";
const FILTER_INPUT =
	"px-2.5 py-[7px] border border-border-mid rounded text-[12.5px] bg-surface outline-none text-text-sb transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] focus:border-accent focus:shadow-[0_0_0_2px_var(--accent-dim)]";
const FOOTER =
	"order-3 sticky bottom-0 bg-sb px-2 pt-[5px] pb-2.5 flex flex-col gap-px border-t border-border-sb";

/**
 * The shell's global affordances: the search trigger, the page filter, the
 * footer the sidebar fills, their
 * keyboard shortcuts (⌘/Ctrl+K toggles search, `/` opens it, ⌘/Ctrl+[ and ]
 * walk the history, like packages/app). `searching` says whether the
 * sidebar shows the palette, so Escape closes it.
 */
export const ShellChrome = Html.component({
	name: "ShellChrome",
	props: Schema.Struct({ searching: Schema.Boolean }),
	model: Schema.Struct({}),
	message: ChromeMessage,
	events: ChromeEvents,
	// The sidebar's own footer buttons (New page, Help), before Trash.
	slots: ["footer"],
	restore: false,
}).make({
	init: () => ({}),
	update: {
		ChangedFilter: ($, { value }) =>
			$.emit(ChromeEvents.FilteredPages({ value })),
		OpenedSearch: ($) => $.emit(ChromeEvents.OpenedSearch()),
		ToggledSearch: ($) => $.emit(ChromeEvents.ToggledSearch()),
		ClosedSearch: ($) => $.emit(ChromeEvents.ClosedSearch()),
		WentBack: ($) => $.run(Router.Back.make().pipe(Command.asNoop)),
		WentForward: ($) => $.run(Router.Forward.make().pipe(Command.asNoop)),
	},
	subscriptions: ({ props }) => [
		HtmlSubscription.shortcuts([
			{
				key: "k",
				mod: true,
				message: ChromeMessage.ToggledSearch(),
				whileTyping: true,
			},
			{ key: "/", message: ChromeMessage.OpenedSearch() },
			{ key: "[", mod: true, message: ChromeMessage.WentBack() },
			{ key: "]", mod: true, message: ChromeMessage.WentForward() },
			...(!props.searching
				? []
				: [
						{
							key: "Escape",
							message: ChromeMessage.ClosedSearch(),
							whileTyping: true,
							whileModal: true,
						},
					]),
		]),
	],
	view: (h) => {
		// `contents`: the buttons become flex items of the sidebar, ordered around the page tree.
		return h.div.class("contents").children(
			h.div.class(SEARCH_TOP).children(
				h.button
					.class(SEARCH_TRIGGER)
					.attr("type", "button")
					.attr("aria-label", "Search")
					.attr("title", "Open quick search")
					.attr("data-search-trigger", "")
					.on("click", ChromeMessage.OpenedSearch())
					.children(h.span.children("Search…"), h.kbd.children("⌘K")),
				h.input
					.class(FILTER_INPUT)
					.attr("type", "text")
					.attr("name", "page-filter")
					.attr("aria-label", "Filter visible pages")
					.attr("placeholder", "Filter visible pages")
					.on("input", ({ value }) => ChromeMessage.ChangedFilter({ value })),
			),
			h.div.class(FOOTER).children(h.slots.footer),
		);
	},
});
