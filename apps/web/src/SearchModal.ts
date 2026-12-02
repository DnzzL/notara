import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import type { PageSummary } from "./domain.ts";
import { failureLabel } from "./failure.ts";
import { WorkspacePages } from "./queries.ts";
import { AppRoute } from "./routes.ts";
import type { SearchHit } from "./ShellApi.ts";
import { RecentPageIds, SearchPages } from "./shellQueries.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

export const SearchMessage = UiSchema.TaggedEnum({
	ChangedQuery: { value: Schema.String },
	PressedKey: { key: Schema.String },
	ClickedHit: { pageId: Schema.String },
	HoveredHit: { index: Schema.Number },
	ClickedClose: {},
});

export const SearchEvents = UiSchema.TaggedEnum({ Closed: {} });

/** Pages first, then blocks: the one order arrows, Enter and the view share. */
export const orderHits = (hits: ReadonlyArray<SearchHit>) => [
	...hits.filter((h) => h.type === "page"),
	...hits.filter((h) => h.type === "block"),
];

/** Recent pages still in this workspace, in the order they were opened. */
export const recentPages = (
	ids: ReadonlyArray<string>,
	pages: ReadonlyArray<PageSummary>,
): ReadonlyArray<PageSummary> =>
	ids.flatMap((id) => pages.filter((p) => p.id === id && !p.isDeleted));

const SearchInput = Html.ref("SearchModal.input", "input");

export const SearchModalNoDeps = Html.component({
	name: "SearchModal",
	props: Schema.Struct({ workspaceId: Schema.String }),
	model: Schema.Struct({ query: Schema.String, selected: Schema.Number }),
	message: SearchMessage,
	events: SearchEvents,
	restore: false,
	reads: { ws: WorkspaceContext },
	queries: {
		// No query, no request: the empty palette lists recent pages instead.
		hits: {
			query: SearchPages,
			debounce: "150 millis",
			args: ({ props, model }) =>
				model.query.trim() === ""
					? undefined
					: { workspaceId: props.workspaceId, query: model.query.trim() },
		},
		recentIds: { query: RecentPageIds, args: () => ({}) },
		pages: {
			query: WorkspacePages,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: ($) =>
		$.set({ query: "", selected: 0 }).run(
			HtmlCommand.focus(SearchInput, () => Component.noop),
		),
	update: {
		ChangedQuery: ($, { value }) => $.evolve({ query: value, selected: 0 }),
		PressedKey: ($, { key }) => {
			if (key === "Escape") return $.emit(SearchEvents.Closed());
			const hits = items($.model.query, $.queries);
			if (key === "ArrowDown")
				return $.evolve({
					selected: Math.min(
						$.model.selected + 1,
						Math.max(hits.length - 1, 0),
					),
				});
			if (key === "ArrowUp")
				return $.evolve({ selected: Math.max($.model.selected - 1, 0) });
			if (key === "Home") return $.evolve({ selected: 0 });
			if (key === "End")
				return $.evolve({ selected: Math.max(hits.length - 1, 0) });
			const hit = hits[$.model.selected];
			return key === "Enter" && hit !== undefined
				? $.emit(SearchEvents.Closed()).run(
						openPage($.reads.ws.slug, hit.pageId),
					)
				: $.model;
		},
		ClickedHit: ($, { pageId }) =>
			$.emit(SearchEvents.Closed()).run(openPage($.reads.ws.slug, pageId)),
		HoveredHit: ($, { index }) => $.evolve({ selected: index }),
		ClickedClose: ($) => $.emit(SearchEvents.Closed()),
	},
	view: (h, model) => {
		const query = model.query.trim();
		const row = (
			key: string,
			index: number,
			pageId: string,
			icon: string,
			title: string,
			subtitle: string | null,
		) =>
			h.div
				.key(key)
				.class(
					`flex items-center gap-2.5 px-2.5 py-2 cursor-pointer rounded transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3${index === model.selected ? " bg-accent-dim" : ""}`,
				)
				.attr("role", "option")
				.attr("aria-selected", index === model.selected ? "true" : "false")
				.on("click", SearchMessage.ClickedHit({ pageId }))
				.on("pointerenter", SearchMessage.HoveredHit({ index }))
				.children(
					h.span
						.class("text-[15px] shrink-0 w-[22px] text-center")
						.children(icon),
					h.div
						.class("flex-1 min-w-0 flex flex-col gap-0.5")
						.children(
							h.span
								.class(
									"text-[13.5px] text-text whitespace-nowrap overflow-hidden text-ellipsis",
								)
								.children(highlight(h, title, query)),
							subtitle !== null &&
								h.span
									.class(
										"text-[11.5px] text-text-3 whitespace-nowrap overflow-hidden text-ellipsis",
									)
									.children(subtitle),
						),
				);
		const heading = (label: string) =>
			h.div
				.class(
					"px-2.5 py-1.5 text-[10.5px] font-semibold text-text-3 uppercase tracking-[0.07em]",
				)
				.children(label);
		const section = (
			label: string,
			icon: string,
			hits: ReadonlyArray<SearchHit>,
			offset: number,
		) =>
			hits.length === 0
				? null
				: h.div.key(label).children(
						heading(label),
						hits.map((hit, i) =>
							row(
								`${hit.type}:${hit.id}`,
								offset + i,
								hit.pageId,
								icon,
								hit.title || "Untitled",
								hit.type === "block" ? hit.content.slice(0, 120) : null,
							),
						),
					);
		const message = (text: string) =>
			h.div
				.class("py-7 px-4 text-center text-text-3 text-[13.5px]")
				.children(text);

		const recent = recentOf(h.queries);
		return h.div
			.class(
				"fixed inset-0 z-[10000] flex items-start justify-center pt-[14vh] bg-scrim backdrop-blur-[8px] [animation:fade-in_0.12s_var(--ease)]",
			)
			.children(
				h.div
					.class(
						"w-[600px] max-w-[90vw] bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] overflow-hidden flex flex-col max-h-[420px] [animation:modal-pop_0.17s_var(--ease-spring)]",
					)
					.attr("role", "dialog")
					.attr("aria-modal", "true")
					.attr("aria-label", "Search")
					.children(
						h.div
							.class(
								"flex items-center px-4 py-3 border-b border-border gap-2.5",
							)
							.children(
								h.span.class("text-base shrink-0 text-text-3").children("🔍"),
								kit
									.input(h, { look: "searchInput" })
									.attr("type", "text")
									.attr("name", "search")
									.attr("role", "searchbox")
									.attr("aria-label", "Search pages")
									.attr("placeholder", "Search pages and content...")
									.ref(SearchInput)
									.value(model.query)
									.on("input", ({ value }) =>
										SearchMessage.ChangedQuery({ value }),
									)
									.on("keydown", ({ key }) =>
										SearchMessage.PressedKey({ key }),
									),
							),
						h.div
							.class(
								"overflow-y-auto max-h-[300px] p-1.5 [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm",
							)
							.attr("role", "listbox")
							.children(
								query === ""
									? recent.length === 0
										? message("Start typing to search...")
										: h.div.children(
												heading("Recent"),
												recent.map((page, i) =>
													row(
														page.id,
														i,
														page.id,
														page.icon || "📄",
														page.title || "Untitled",
														"Recent page",
													),
												),
											)
									: AsyncResult.match(h.queries.hits, {
											onInitial: () =>
												h.div
													.attr("aria-busy", "true")
													.children(message("Searching…")),
											onFailure: (failure) => {
												const label = failureLabel("Search failed", failure);
												return h.div
													.attr("role", "alert")

													.attr("title", label)
													.attr("aria-label", label)
													.children(message("Search failed"));
											},
											onSuccess: ({ value }) => {
												const pages = value.filter((x) => x.type === "page");
												const blocks = value.filter((x) => x.type === "block");
												return value.length === 0
													? message("No results found")
													: h.div.children(
															section("Pages", "📄", pages, 0),
															section(
																"Blocks in Pages",
																"📝",
																blocks,
																pages.length,
															),
														);
											},
										}),
							),
						h.div
							.class(
								"flex justify-end gap-4 px-4 py-2 border-t border-border text-[11px] text-text-3",
							)
							.children(
								h.span.children("↑↓ Navigate"),
								h.span.children("Enter Open"),
								h.span.children("Esc Close"),
							),
					),
			);
	},
});

/** The matched part of a title in a <mark>, like the app. */
const highlight = <M>(h: Html.H<M>, text: string, query: string) => {
	const i = query === "" ? -1 : text.toLowerCase().indexOf(query.toLowerCase());
	return i === -1
		? text
		: h.span.children(
				text.slice(0, i),
				h.mark
					.class("bg-accent-mid p-0 rounded-sm")
					.children(text.slice(i, i + query.length)),
				text.slice(i + query.length),
			);
};

type Results = {
	readonly hits: AsyncResult.AsyncResult<ReadonlyArray<SearchHit>, string>;
	readonly recentIds: AsyncResult.AsyncResult<ReadonlyArray<string>, never>;
	readonly pages: AsyncResult.AsyncResult<ReadonlyArray<PageSummary>, string>;
};

const recentOf = (q: Results) =>
	AsyncResult.isSuccess(q.recentIds) && AsyncResult.isSuccess(q.pages)
		? recentPages(q.recentIds.value, q.pages.value)
		: [];

/** What arrows, Enter and the view walk: recent pages, or the hits. */
const items = (query: string, q: Results): ReadonlyArray<{ pageId: string }> =>
	query.trim() === ""
		? recentOf(q).map((p) => ({ pageId: p.id }))
		: AsyncResult.isSuccess(q.hits)
			? orderHits(q.hits.value)
			: [];

const openPage = (slug: string, pageId: string) =>
	Router.push(AppRoute, AppRoute.Page({ params: { slug, pageId } })).pipe(
		Command.asNoop,
	);

export const SearchModal = SearchModalNoDeps.pipe(
	Component.provide([
		SearchPages.layer,
		RecentPageIds.layer,
		WorkspacePages.layer,
	]),
);
