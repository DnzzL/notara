import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AppRoute } from "./routes.ts";
import type { Backlink } from "./ShellApi.ts";
import { PageBacklinks } from "./shellQueries.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

export const BacklinksMessage = UiSchema.TaggedEnum({
	ClickedToggle: {},
	ClickedBacklink: { pageId: Schema.String },
});

/** What a backlink row says about the block that links here. */
export const snippetOf = (link: Backlink) =>
	link.blockType === "pageLink"
		? "🔗 Linked page"
		: link.content.length > 100
			? `${link.content.slice(0, 100)}...`
			: link.content;

const MUTED = { padding: "8px 12px", color: "var(--text-2)" };

/** "N backlinks" under the page: folded, then the pages that link here. */
export const BacklinksPanelNoDeps = Html.component({
	name: "BacklinksPanel",
	props: Schema.Struct({
		workspaceId: Schema.String,
		pageId: Schema.String,
	}),
	model: Schema.Struct({ expanded: Schema.Boolean }),
	message: BacklinksMessage,
	reads: { ws: WorkspaceContext },
	queries: {
		links: {
			query: PageBacklinks,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.pageId,
			}),
		},
	},
}).make({
	init: () => ({ expanded: false }),
	update: {
		ClickedToggle: ($) => $.evolve({ expanded: !$.model.expanded }),
		ClickedBacklink: ($, { pageId }) =>
			$.run(
				Router.push(
					AppRoute,
					AppRoute.Page({ params: { slug: $.reads.ws.slug, pageId } }),
				).pipe(Command.asNoop),
			),
	},
	view: (h, model) => {
		const links = h.queries.links;
		const loading = AsyncResult.isInitial(links);
		const value = AsyncResult.isSuccess(links) ? links.value : [];
		const count = value.length;
		return h.div.class("mt-6 pt-2 border-t border-border").children(
			kit
				.button(h, { look: "backlinkToggle" })
				.attr("aria-expanded", model.expanded ? "true" : "false")
				.style({
					display: "flex",
					alignItems: "center",
					gap: "8px",
					padding: "8px 12px",
					width: "100%",
					background: "transparent",
					border: "none",
					cursor: "pointer",
					fontSize: "13px",
					color: "var(--text-2)",
				})
				.on("click", BacklinksMessage.ClickedToggle())
				.children(
					h.span.class("text-[10px]").children(model.expanded ? "▼" : "▶"),
					h.span.children(
						loading
							? "Loading..."
							: `${count} backlink${count !== 1 ? "s" : ""}`,
					),
				),
			model.expanded &&
				h.div
					.class("backlinks-list")
					.style({ padding: "4px 0", maxHeight: "200px", overflowY: "auto" })
					.children(
						loading && h.div.style(MUTED).children("Loading backlinks..."),
						!loading &&
							count === 0 &&
							h.div.style(MUTED).children("No pages reference this page"),
						value.map((link) =>
							kit
								.button(h, { look: "backlinkRow" })
								.key(link.blockId)
								.style({
									display: "block",
									width: "100%",
									padding: "8px 16px",
									background: "transparent",
									border: "none",
									cursor: "pointer",
									textAlign: "left",
									fontSize: "13px",
								})
								.on(
									"click",
									BacklinksMessage.ClickedBacklink({ pageId: link.pageId }),
								)
								.children(
									h.div
										.class("backlink-page-title")
										.style({
											fontWeight: "500",
											marginBottom: "4px",
											color: "var(--text)",
										})
										.children(`📄 ${link.pageTitle}`),
									h.div
										.class("backlink-snippet")
										.style({
											color: "var(--text-2)",
											fontSize: "12px",
											lineHeight: "1.4",
										})
										.children(snippetOf(link)),
								),
						),
					),
		);
	},
});

export const BacklinksPanel = BacklinksPanelNoDeps.pipe(
	Component.provide(PageBacklinks.layer),
);
