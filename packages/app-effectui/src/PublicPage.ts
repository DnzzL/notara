import { Editor } from "@tiptap/core";
import { Effect, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { blockContent, sharedExtensions } from "./components/editorSchema.ts";
import {
	blockDepths,
	type PublicDatabase,
	type PublicPageData,
	rewriteAttachmentUrls,
} from "./domain.ts";
import { SharedPage } from "./queries.ts";

type H = Html.H<never>;

/** Blocks the server serves blank because they reach outside this page. */
const PLACEHOLDER_LABEL: Record<string, string> = {
	pageLink: "Linked page — not part of this shared page",
	database: "Table — not part of this shared page",
	viewReference: "View — not part of this shared page",
	people: "People",
};

/** A cell already narrowed by the server (redacted cells arrive as null). */
const formatCell = (value: unknown): string => {
	if (value === null || value === undefined) return "";
	if (typeof value === "boolean") return value ? "✓" : "";
	if (Array.isArray(value)) return value.join(", ");
	return String(value);
};

const placeholder = (h: H, key: string, label: string) =>
	h.div.key(key).class("public-placeholder").children(label);

const databaseTable = (h: H, key: string, database: PublicDatabase) =>
	h.div
		.key(key)
		.class("public-table")
		.children(
			h.table.children(
				h.thead.children(
					h.tr.children(
						h.th.children("Title"),
						database.fields.map((f) => h.th.key(f.id).children(f.name)),
					),
				),
				h.tbody.children(
					database.records.map((r) =>
						h.tr.key(r.id).children(
							h.td.children(r.title),
							database.fields.map((f) =>
								h.td.key(f.id).children(formatCell(r.values[f.name])),
							),
						),
					),
				),
			),
		);

/** Image, PDF and file blocks keep `{ src, fileName }` as JSON in `content`. */
const mediaBlock = (
	h: H,
	block: { id: string; type: string; content: string },
	token: string,
) => {
	let data: { src?: string; fileName?: string } | null = null;
	try {
		data = JSON.parse(block.content.replace(/<[^>]*>/g, "").trim());
	} catch {
		data = null;
	}
	if (!data?.src) return h.span.key(block.id).attr("hidden", "");
	const src = rewriteAttachmentUrls(data.src, token);
	const name = data.fileName ?? "Attachment";
	return block.type === "image"
		? h.img
				.key(block.id)
				.class("public-image")
				.attr("src", src)
				.attr("alt", name)
		: h.a
				.key(block.id)
				.class("public-file")
				.attr("href", src)
				.attr("target", "_blank")
				.attr("rel", "noreferrer")
				.children(block.type === "pdf" ? "📕 " : "📎 ", name);
};

// Block content is TipTap HTML, never put in the page as is: like the app's
// ReadOnlyPage, it goes through the editor's own schema, mounted read-only.
// ProseMirror drops any markup the schema does not know, so that is the
// sanitiser, the same one the editor uses.
export const ReadOnlyEditor = Mount.makeStream(
	"ReadOnlyEditor",
	{ args: { type: Schema.String, content: Schema.String } },
	(node: HTMLElement, args) =>
		Stream.callback<never>(() =>
			Effect.acquireRelease(
				Effect.sync(
					() =>
						new Editor({
							element: node,
							editable: false,
							extensions: sharedExtensions(args.type),
							content: args.content,
						}),
				),
				(editor) => Effect.sync(() => editor.destroy()),
			),
		),
);

const readOnlyBlock = (
	h: H,
	block: { id: string; type: string; content: string },
	token: string,
	databases: PublicPageData["databases"],
) => {
	if (block.type === "database") {
		const database = databases[block.content];
		return database
			? databaseTable(h, block.id, database)
			: placeholder(h, block.id, PLACEHOLDER_LABEL.database as string);
	}
	const label = PLACEHOLDER_LABEL[block.type];
	if (label) return placeholder(h, block.id, label);
	if (block.type === "divider")
		return h.hr.key(block.id).class("my-4 border-border");
	if (block.type === "image" || block.type === "pdf" || block.type === "file")
		return mediaBlock(h, block, token);
	return h.div.key(block.id).onMount(
		ReadOnlyEditor({
			type: block.type,
			content: rewriteAttachmentUrls(blockContent(block), token),
		}),
	);
};

const madeWithNotara = (h: H) =>
	h.footer
		.class("public-footer")
		.children(
			h.a
				.attr("href", "https://github.com/DnzzL/notara")
				.attr("target", "_blank")
				.attr("rel", "noreferrer")
				.children("Made with Notara"),
		);

/**
 * A shared page, open to anyone with the link: no session, no workspace. It
 * reads through the public query only, never the RPC client, and the server has
 * already blanked blocks that point outside the shared page.
 */
export const PublicPage = Html.component({
	name: "PublicPage",
	props: Schema.Struct({ token: Schema.String }),
	model: Schema.Null,
	message: Schema.Never,
	queries: {
		page: { query: SharedPage, args: ({ props }) => ({ token: props.token }) },
	},
})
	.make({
		init: () => null,
		update: ($) => $.model,
		view: (h) => {
			const { token } = h.props;
			return AsyncResult.match(h.queries.page, {
				onInitial: () =>
					h.p
						.class("public-status")
						.attr("aria-busy", "true")
						.children("Loading…"),
				// The reader is told the link does not work, never why.
				onFailure: () =>
					h.div
						.class("public-gone")
						.children(
							h.h1.children("This page isn't available"),
							h.p.children(
								"The link may have been turned off, or the page may have been deleted. Ask whoever shared it for a new one.",
							),
							madeWithNotara(h),
						),
				onSuccess: ({ value }) => {
					const { page, blocks, databases, orphanDatabaseIds } = value;
					const depths = blockDepths(blocks);
					return h.div.children(
						// The app's ReadOnlyPage classes: `.public-page h1` would also
						// restyle the blocks' own headings.
						h.article.class("max-w-[720px] mx-auto px-6 py-12").children(
							page.coverUrl !== null &&
								h.img
									.class("public-cover")
									.attr("src", rewriteAttachmentUrls(page.coverUrl, token))
									.attr("alt", ""),
							h.h1
								.class(
									"[font-family:var(--font-title)] text-[34px] font-bold tracking-[-0.02em] text-text mb-6",
								)
								.children(
									page.icon !== null &&
										h.span.class("mr-2.5").children(page.icon),
									page.title,
								),
							blocks.map((block) =>
								h.div
									.key(block.id)
									.style({
										marginLeft: `${(depths.get(block.id) ?? 0) * 24}px`,
									})
									.children(readOnlyBlock(h, block, token, databases)),
							),
							// Databases made through the UI that no block points at.
							orphanDatabaseIds.flatMap((id) => {
								const database = databases[id];
								return database
									? [databaseTable(h, `orphan-${id}`, database)]
									: [];
							}),
						),
						madeWithNotara(h),
					);
				},
			});
		},
	})
	.pipe(Component.provide(SharedPage.layer));
