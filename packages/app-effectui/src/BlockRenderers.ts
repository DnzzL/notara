import { Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { buttonClass } from "#button-styles";
import { WorkspacePages } from "./queries.ts";
import { AppRoute } from "./routes.ts";
import { WorkspaceMembers } from "./shellQueries.ts";

// packages/app's blocks/*-block.tsx, one for one: same markup, same classes.

/** JSON content, bare or wrapped in tags by TipTap: renderer-registry's rule. */
export const parseBlockJson = <T>(content: string): T | null => {
	for (const s of [content, content.replace(/<[^>]*>/g, "").trim()])
		if (s.startsWith("{"))
			try {
				return JSON.parse(s) as T;
			} catch {
				/* next */
			}
	return null;
};

const formatSize = (bytes: number) =>
	bytes < 1024
		? `${bytes} B`
		: bytes < 1024 * 1024
			? `${(bytes / 1024).toFixed(1)} KB`
			: `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const FILE_ICONS: Record<string, string> = {
	pdf: "📄",
	doc: "📝",
	docx: "📝",
	xls: "📊",
	xlsx: "📊",
	csv: "📊",
	zip: "📦",
	gz: "📦",
	tar: "📦",
	rar: "📦",
	mp3: "🎵",
	wav: "🎵",
	mp4: "🎬",
	mov: "🎬",
	avi: "🎬",
	ppt: "📊",
	pptx: "📊",
	json: "{ }",
	txt: "📝",
};

type Upload = { src?: string; fileName?: string; size?: number };

export const ImageBlock = <M>(h: Html.H<M>, content: string) => {
	const data = parseBlockJson<Upload>(content);
	const src = data?.src ?? content.match(/src=["']([^"']+)["']/)?.[1];
	return src === undefined
		? h.div.class("block-image-placeholder").children("Click to add image")
		: h.img
				.class("block-image")
				.attr("src", src)
				.attr("alt", data?.fileName || "Block image")
				.style({
					maxWidth: "100%",
					borderRadius: "4px",
					display: "block",
					margin: "4px 0",
				});
};

export const FileBlock = <M>(h: Html.H<M>, content: string) => {
	const data = parseBlockJson<Upload>(content);
	if (data?.src === undefined)
		return h.div.class("block-file-placeholder").children("File not found");
	const fileName = data.fileName || "file";
	const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
	return h.div
		.class("block-file")
		.children(
			h.span.class("block-file-icon").children(FILE_ICONS[ext] ?? "📎"),
			h.div
				.class("block-file-info")
				.children(
					h.span.class("block-file-name").children(fileName),
					data.size !== undefined &&
						h.span.class("block-file-size").children(formatSize(data.size)),
				),
			h.a
				.class("block-file-download")
				.attr("href", data.src)
				.attr("download", fileName)
				.attr("target", "_blank")
				.attr("rel", "noopener noreferrer")
				.children("Download"),
		);
};

/** The PDF card; `preview` is whether the frame below it is open. */
export const PdfBlock = <M>(
	h: Html.H<M>,
	content: string,
	preview: boolean,
	onToggle: M,
) => {
	const data = parseBlockJson<Upload>(content);
	if (data?.src === undefined)
		return h.div.class("block-image-placeholder").children("PDF not found");
	const fileName = data.fileName || "document.pdf";
	return h.div.class("block-pdf").children(
		h.div.class("block-pdf-card").children(
			h.span.class("block-pdf-card-icon").children("📄"),
			h.div
				.class("block-pdf-card-info")
				.children(
					h.span.class("block-pdf-card-name").children(fileName),
					data.size !== undefined &&
						h.span.class("block-pdf-card-size").children(formatSize(data.size)),
				),
			h.div.class("block-pdf-card-actions").children(
				h.button
					.class("block-pdf-card-btn")
					.attr("type", "button")
					.on("click", onToggle)
					.children(preview ? "Hide preview" : "Preview"),
				h.a
					.class("block-pdf-card-btn")
					.attr("href", data.src)
					.attr("target", "_blank")
					.attr("rel", "noopener noreferrer")
					.children("Open"),
			),
		),
		preview &&
			h.iframe
				.class("block-pdf-frame")
				.attr("src", data.src)
				.attr("title", fileName),
	);
};

// ── Link to page ─────────────────────────────────────────────────────────────

const PICKER_ROW =
	"flex items-center gap-2 px-2 py-[7px] border-none bg-transparent cursor-pointer rounded text-[13px] text-text-2 text-left [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text";

export const PageLinkMessage = UiSchema.TaggedEnum({
	ChangedQuery: { value: Schema.String },
	PressedKey: { key: Schema.String },
	ClickedPage: { pageId: Schema.String },
});

export const PickerEvents = UiSchema.TaggedEnum({
	/** The block's new content. */
	Changed: { content: Schema.String },
});

/**
 * A page-link block: a card that opens the page, or, while it points at no
 * page yet (just made by /page), a picker that sets it.
 */
export const PageLinkBlockNoDeps = Html.component({
	name: "PageLinkBlock",
	props: Schema.Struct({
		workspaceId: Schema.String,
		slug: Schema.String,
		content: Schema.String,
	}),
	model: Schema.Struct({ picking: Schema.Boolean, query: Schema.String }),
	message: PageLinkMessage,
	events: PickerEvents,
	restore: false,
	queries: {
		pages: {
			query: WorkspacePages,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	// Legacy content is raw HTML; the current one is the bare page id.
	init: ($) => ({ picking: pageIdOf($.props.content) === "", query: "" }),
	update: {
		ChangedQuery: ($, { value }) => $.evolve({ query: value }),
		PressedKey: ($, { key }) => {
			if (key === "Escape") return $.evolve({ picking: false });
			const first = visiblePages($.queries.pages, $.model.query)[0];
			return key === "Enter" && first !== undefined
				? $.evolve({ picking: false }).emit(
						PickerEvents.Changed({ content: first.id }),
					)
				: $.model;
		},
		ClickedPage: ($, { pageId }) =>
			$.evolve({ picking: false }).emit(
				PickerEvents.Changed({ content: pageId }),
			),
	},
	view: (h, model) => {
		const pageId = pageIdOf(h.props.content);
		if (pageId === "" || model.picking) {
			const visible = visiblePages(h.queries.pages, model.query);
			return h.div
				.class(
					"flex flex-col w-[320px] max-w-full bg-surface border border-border-mid rounded shadow-[var(--shadow-md)] p-1.5",
				)
				.children(
					h.input
						.class(
							"border border-border rounded-lg px-2 py-[7px] text-[13px] outline-none bg-surface-2 text-text [font-family:var(--font-ui)] focus:border-accent",
						)
						.attr("name", "page-link-search")
						.attr("placeholder", "Link to page…")
						.attr("aria-label", "Link to page")
						.prop("value", model.query)
						.on("input", ({ value }) => PageLinkMessage.ChangedQuery({ value }))
						.on("keydown", ({ key }) =>
							key === "Escape" || key === "Enter"
								? PageLinkMessage.PressedKey({ key })
								: undefined,
						),
					h.div
						.class("flex flex-col gap-px max-h-[280px] overflow-y-auto mt-1")
						.children(
							visible.length === 0
								? h.div
										.class("p-3 text-text-3 text-[13px] text-center")
										.children("No pages")
								: visible.map((p) =>
										h.button
											.key(p.id)
											.class(PICKER_ROW)
											.attr("type", "button")
											.on(
												"click",
												PageLinkMessage.ClickedPage({ pageId: p.id }),
											)
											.children(
												h.span.children(p.icon || "📄"),
												h.span
													.style({
														flex: "1",
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
													})
													.children(p.title || "Untitled"),
											),
									),
						),
				);
		}
		const pages = AsyncResult.isSuccess(h.queries.pages)
			? h.queries.pages.value
			: null;
		const page = pages?.find((p) => p.id === pageId);
		if (pages !== null && page === undefined)
			return h.div
				.class(
					"inline-flex items-center gap-2 max-w-full my-[3px] px-3 py-1.5 rounded bg-danger-dim border border-danger-mid text-danger text-[13px]",
				)
				.children("Page no longer exists");
		return h.a
			.class(
				"inline-flex items-center gap-2 px-3 py-1.5 my-[3px] bg-surface-2 border border-border rounded text-[13.5px] text-text-2 no-underline max-w-full cursor-pointer transition-[background,border-color,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:border-border-mid hover:text-text",
			)
			.attr(
				"href",
				AppRoute.print(
					AppRoute.Page({ params: { slug: h.props.slug, pageId } }),
				),
			)
			.children(
				h.span.class("text-[15px] shrink-0").children(page?.icon || "📄"),
				h.span
					.class(
						"flex-1 overflow-hidden text-ellipsis whitespace-nowrap underline decoration-border-mid",
					)
					.children(page?.title || "Untitled"),
			);
	},
});

const pageIdOf = (content: string) => (content.startsWith("<") ? "" : content);

const visiblePages = (
	pages: AsyncResult.AsyncResult<
		ReadonlyArray<{
			id: string;
			title: string;
			icon: string | null;
			isDeleted: boolean;
		}>,
		string
	>,
	query: string,
) => {
	const q = query.trim().toLowerCase();
	return (AsyncResult.isSuccess(pages) ? pages.value : [])
		.filter(
			(p) => !p.isDeleted && (q === "" || p.title.toLowerCase().includes(q)),
		)
		.slice(0, 20);
};

export const PageLinkBlock = PageLinkBlockNoDeps.pipe(
	Component.provide(WorkspacePages.layer),
);

// ── People ───────────────────────────────────────────────────────────────────

const parseIds = (content: string): ReadonlyArray<string> => {
	try {
		const ids: unknown = JSON.parse(content || "[]");
		return Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : [];
	} catch {
		return [];
	}
};

export const PeopleMessage = UiSchema.TaggedEnum({
	ChangedQuery: { value: Schema.String },
	PressedKey: { key: Schema.String },
	ClickedPerson: { userId: Schema.String },
	ClickedOpen: {},
	ClickedDone: {},
});

const AVATAR =
	"inline-flex items-center justify-center rounded-full bg-accent-dim text-accent-2 text-[11px] font-semibold shrink-0";

/** A people block: chips of the assigned members, or the member picker. */
export const PeopleBlockNoDeps = Html.component({
	name: "PeopleBlock",
	props: Schema.Struct({ workspaceId: Schema.String, content: Schema.String }),
	model: Schema.Struct({ picking: Schema.Boolean, query: Schema.String }),
	message: PeopleMessage,
	events: PickerEvents,
	restore: false,
	queries: {
		members: {
			query: WorkspaceMembers,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: ($) => ({ picking: parseIds($.props.content).length === 0, query: "" }),
	update: {
		ChangedQuery: ($, { value }) => $.evolve({ query: value }),
		PressedKey: ($, { key }) =>
			key === "Escape" ? $.evolve({ picking: false }) : $.model,
		ClickedPerson: ($, { userId }) => {
			const ids = parseIds($.props.content);
			const next = ids.includes(userId)
				? ids.filter((x) => x !== userId)
				: [...ids, userId];
			// Unpicking the last one closes the picker, as in the app.
			const close = ids.includes(userId) && ids.length <= 1;
			return $.evolve({ picking: !close && $.model.picking }).emit(
				PickerEvents.Changed({ content: JSON.stringify(next) }),
			);
		},
		ClickedOpen: ($) => $.evolve({ picking: true }),
		ClickedDone: ($) => $.evolve({ picking: false }),
	},
	view: (h, model) => {
		const ids = parseIds(h.props.content);
		const members = AsyncResult.isSuccess(h.queries.members)
			? h.queries.members.value
			: [];
		const q = model.query.trim().toLowerCase();
		const visible =
			q === ""
				? members
				: members.filter(
						(m) =>
							m.name.toLowerCase().includes(q) ||
							m.email.toLowerCase().includes(q),
					);
		return h.div.class("py-1").children(
			ids.length > 0 &&
				!model.picking &&
				h.div.class("flex flex-wrap gap-1.5 items-center").children(
					ids.map((uid) => {
						const name =
							members.find((m) => m.userId === uid)?.name || uid.slice(0, 8);
						return h.span
							.key(uid)
							.class(
								"inline-flex items-center gap-1.5 bg-surface-3 border border-border rounded-full px-2 py-[2px] pl-[3px] text-[13px] cursor-default text-text-2 transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-4",
							)
							.attr("title", "Click to edit")
							.on("click", PeopleMessage.ClickedOpen())
							.children(
								h.span
									.class(`${AVATAR} w-[22px] h-[22px]`)
									.children(name.charAt(0).toUpperCase()),
								h.span
									.class("overflow-hidden text-ellipsis whitespace-nowrap")
									.children(name),
								h.button
									.class(
										"bg-transparent border-none cursor-pointer text-text-3 text-[14px] p-0 pl-1 leading-none opacity-0 transition-[opacity] duration-[var(--t)] ease-[var(--ease)] group-hover:opacity-100 hover:opacity-100",
									)
									.attr("type", "button")
									.attr("title", "Remove")
									.attr("aria-label", `Remove ${name}`)
									.on("click", PeopleMessage.ClickedPerson({ userId: uid }))
									.children("×"),
							);
					}),
					h.button
						.class(
							"bg-transparent border-[1.5px] border-dashed border-border-mid rounded-full w-7 h-7 inline-flex items-center justify-center cursor-pointer text-text-3 text-[16px] transition-[border-color,color] duration-[var(--t)] ease-[var(--ease)] hover:border-accent hover:text-accent",
						)
						.attr("type", "button")
						.attr("aria-label", "Add people")
						.on("click", PeopleMessage.ClickedOpen())
						.children("+"),
				),
			model.picking &&
				h.div
					.class(
						"bg-surface border border-border-mid rounded-lg p-1.5 shadow-[var(--shadow-lg)] max-h-[280px] flex flex-col",
					)
					.children(
						h.input
							.class(
								"w-full border border-border rounded-lg px-2 py-1.5 text-[13px] outline-none bg-surface-2 text-text box-border",
							)
							.attr("name", "people-search")
							.attr("placeholder", "Search people…")
							.attr("aria-label", "Search people")
							.prop("value", model.query)
							.on("input", ({ value }) => PeopleMessage.ChangedQuery({ value }))
							.on("keydown", ({ key }) =>
								key === "Escape"
									? PeopleMessage.PressedKey({ key })
									: undefined,
							),
						h.div.class("flex-1 overflow-y-auto mt-1").children(
							visible.length === 0
								? h.div
										.class("px-2 py-2.5 text-text-3 text-[13px]")
										.children("No people found")
								: visible.map((m) =>
										h.button
											.key(m.userId)
											.class(
												"flex items-center gap-2 w-full px-2 py-1.5 bg-transparent border-none rounded cursor-pointer text-left text-[13px] text-text transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3",
											)
											.attr("type", "button")
											.on(
												"click",
												PeopleMessage.ClickedPerson({ userId: m.userId }),
											)
											.children(
												h.span
													.class(`${AVATAR} w-6 h-6`)
													.children(m.name.charAt(0).toUpperCase()),
												h.span
													.class(
														"flex-1 overflow-hidden text-ellipsis whitespace-nowrap",
													)
													.children(m.name),
												h.span
													.class("text-[11px] text-text-3")
													.children(m.email),
												ids.includes(m.userId) &&
													h.span.class("text-accent text-[14px]").children("✓"),
											),
									),
						),
						ids.length > 0 &&
							h.button
								.class(
									`${buttonClass({ variant: "primary", size: "sm" })} w-full mt-1`,
								)
								.attr("type", "button")
								.on("click", PeopleMessage.ClickedDone())
								.children("Done"),
					),
		);
	},
});

export const PeopleBlock = PeopleBlockNoDeps.pipe(
	Component.provide(WorkspaceMembers.layer),
);
