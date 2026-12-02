import { Editor, Extension, getHTMLFromFragment } from "@tiptap/core";
import { Effect, Queue, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import { ulid } from "ulidx";
import {
	BlockNavigationExtension,
	detectBlockTypeFromEditor,
} from "./components/BlockNavigationExtension.ts";
import { applyFocus } from "./components/blockEditing.ts";
import { blockContent, sharedExtensions } from "./components/editorSchema.ts";
import { PageReferenceExtension } from "./components/PageReferenceExtension.ts";
import { createPageReferenceRender } from "./components/PageReferenceMenu.tsx";
import { mergeBlocks } from "./lib/blockDocument.ts";
import { fitInViewport, watchFit } from "./ui/place.ts";

// ── The host seam ────────────────────────────────────────────────────────────
//
// TipTap/ProseMirror stays the editing engine: one isolated editor per block
// (the settled architecture), attached to a host node by a Mount. The Mount is
// the whole boundary: args in (what the Model says), facts out (what the user
// did). The Model never sees an Editor, a ProseMirror node or a DOM event.
//
// The keys are ./components/BlockNavigationExtension.ts, page references
// ./components/PageReferenceExtension.ts and PageReferenceMenu.tsx: this file only turns their callbacks
// into facts.

const SAVE_DEBOUNCE_MS = 500;

/** Where the caret lands: `FocusTarget` (./components/blockEditing.ts). */
export const FocusTarget = Schema.Union([
	Schema.Struct({ kind: Schema.Literal("start") }),
	Schema.Struct({ kind: Schema.Literal("end") }),
	Schema.Struct({ kind: Schema.Literal("offset"), offset: Schema.Number }),
	Schema.Struct({
		kind: Schema.Literal("column"),
		x: Schema.Number,
		edge: Schema.Literals(["top", "bottom"]),
	}),
]);
export type FocusTarget = typeof FocusTarget.Type;

/**
 * A request for the caret. A new `seq` is a new request: the host applies each
 * one once, a remount with the same request applies it again (that is how a
 * new block gets the caret). `content`, when set, replaces the editor's
 * document first, as an in-place slash command needs: the focused editor is
 * the one place the Model's content never reaches otherwise. `merge` is the
 * HTML of a block merged into this one: the host joins it to its own live
 * document with `mergeBlocks` (./lib/blockDocument.ts) (it needs a DOM), puts the caret
 * at the seam and reports the result as an edit.
 */
export const FocusRequest = Schema.Struct({
	seq: Schema.Number,
	target: FocusTarget,
	content: Schema.NullOr(Schema.String),
	merge: Schema.NullOr(Schema.String),
});
export type FocusRequest = typeof FocusRequest.Type;

/** What a block's editor reports. Pure data: HTML strings, no editor handle. */
export type HostEvent =
	| { readonly _tag: "Edited"; readonly html: string; readonly type: string }
	| {
			readonly _tag: "Split";
			readonly before: string;
			readonly after: string;
			readonly newType: string | null;
			readonly currentType: string | null;
			readonly newId: string;
	  }
	| { readonly _tag: "InsertedAfter"; readonly newId: string }
	| { readonly _tag: "MergedBack"; readonly html: string }
	| { readonly _tag: "MergedForward"; readonly html: string }
	| {
			readonly _tag: "LeftEdge";
			readonly dir: "prev" | "next";
			readonly x: number | null;
	  }
	| { readonly _tag: "Reparented"; readonly direction: "in" | "out" }
	| {
			readonly _tag: "Duplicated";
			readonly html: string;
			readonly newId: string;
	  }
	| { readonly _tag: "Stepped"; readonly dir: "up" | "down" }
	| {
			readonly _tag: "SlashTyped";
			readonly query: string;
			readonly top: number;
			readonly left: number;
			/** The block without its `/query`, for commands that leave the block. */
			readonly stripped: string;
	  }
	| { readonly _tag: "SlashGone" }
	| { readonly _tag: "SlashKey"; readonly key: string; readonly newId: string }
	| { readonly _tag: "ClickedPageRef"; readonly pageId: string };

/** The `/query` the caret sits right after, or null. The old front's rule. */
export const slashQuery = (textBeforeCaret: string): string | null =>
	textBeforeCaret.match(/(?:^|\s)\/([\w-]*)$/)?.[1] ?? null;

/** Keys the open slash menu takes before the editor sees them. */
const SLASH_KEYS = new Set(["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"]);

/**
 * The page-reference popup (./components/PageReferenceMenu.tsx), kept inside the viewport: it appends
 * its own node to <body> (the last child right after onStart), which is the
 * panel placed here, as every other floating panel.
 */
const fittedPageReferenceRender = () => {
	const inner = createPageReferenceRender();
	let stop: (() => void) | null = null;
	let popup: HTMLElement | null = null;
	return {
		onStart: (props: Parameters<typeof inner.onStart>[0]) => {
			inner.onStart(props);
			popup = document.body.lastElementChild as HTMLElement;
			stop = watchFit(popup);
		},
		onUpdate: (props: Parameters<typeof inner.onUpdate>[0]) => {
			inner.onUpdate(props);
			if (popup !== null) fitInViewport(popup);
		},
		onKeyDown: inner.onKeyDown,
		onExit: () => {
			stop?.();
			stop = popup = null;
			inner.onExit();
		},
	};
};

export const AttachBlockEditor = Mount.makeStream(
	"AttachBlockEditor",
	{
		args: {
			id: Schema.String,
			type: Schema.String,
			content: Schema.String,
			focus: Schema.NullOr(FocusRequest),
			/** Whether a block sits above / below: arrows and Delete fall through otherwise. */
			hasPrev: Schema.Boolean,
			hasNext: Schema.Boolean,
			slashOpen: Schema.Boolean,
		},
	},
	(node: HTMLElement, args, changes) =>
		Stream.callback<HostEvent>(
			Effect.fnUntraced(function* (queue) {
				// The extensions are built once; they read the newest args here.
				let latest = args;
				let timer: ReturnType<typeof setTimeout> | undefined;
				const emit = (event: HostEvent) => Queue.offerUnsafe(queue, event);
				const flush = (editor: Editor) => {
					if (timer === undefined) return;
					clearTimeout(timer);
					timer = undefined;
					emit({
						_tag: "Edited",
						html: editor.getHTML(),
						type: detectBlockTypeFromEditor(editor),
					});
				};
				const detectSlash = (editor: Editor) => {
					const { from } = editor.state.selection;
					const before = editor.state.doc.textBetween(
						Math.max(0, from - 60),
						from,
						"\n",
						"\0",
					);
					const query = slashQuery(before);
					if (query === null) {
						if (latest.slashOpen) emit({ _tag: "SlashGone" });
						return;
					}
					const coords = editor.view.coordsAtPos(from);
					const tr = editor.state.tr.delete(from - query.length - 1, from);
					emit({
						_tag: "SlashTyped",
						query,
						// Kept on screen, as the old front's SlashMenu does.
						top: Math.min(coords.bottom, window.innerHeight - 300),
						left: Math.min(coords.left, window.innerWidth - 250),
						stripped: getHTMLFromFragment(tr.doc.content, editor.schema),
					});
				};
				const blockKeys = Extension.create({
					name: "notaraBlockKeys",
					priority: 1000,
					addKeyboardShortcuts: () => ({
						"Mod-d": ({ editor }) => {
							emit({
								_tag: "Duplicated",
								html: editor.getHTML(),
								newId: ulid(),
							});
							return true;
						},
						"Mod-Shift-ArrowUp": () => {
							emit({ _tag: "Stepped", dir: "up" });
							return true;
						},
						"Mod-Shift-ArrowDown": () => {
							emit({ _tag: "Stepped", dir: "down" });
							return true;
						},
					}),
				});
				const editor = yield* Effect.acquireRelease(
					Effect.sync(
						() =>
							new Editor({
								element: node,
								extensions: [
									...sharedExtensions(args.type),
									BlockNavigationExtension.configure({
										blockId: args.id,
										callbacks: {
											navigate: (dir, x) => {
												if (!(dir === "prev" ? latest.hasPrev : latest.hasNext))
													return false;
												emit({ _tag: "LeftEdge", dir, x: x ?? null });
												return true;
											},
											mergeWithPrevious: () =>
												emit({ _tag: "MergedBack", html: editor.getHTML() }),
											mergeWithNext: () => {
												if (!latest.hasNext) return false;
												emit({ _tag: "MergedForward", html: editor.getHTML() });
												return true;
											},
											splitBlock: (before, after, newType, currentType) => {
												clearTimeout(timer);
												timer = undefined;
												emit({
													_tag: "Split",
													before,
													after,
													newType: newType ?? null,
													currentType: currentType ?? null,
													newId: ulid(),
												});
											},
											insertBlockAfter: () =>
												emit({ _tag: "InsertedAfter", newId: ulid() }),
											reparent: (direction) =>
												emit({ _tag: "Reparented", direction }),
											// A list leaving its list: written at once, not debounced.
											updateBlock: (_id, html, type) => {
												clearTimeout(timer);
												timer = undefined;
												emit({
													_tag: "Edited",
													html,
													type: type ?? latest.type,
												});
											},
										},
									}),
									PageReferenceExtension.configure({
										// The menu runs its own search (./components/PageReferenceMenu.tsx).
										items: () => [],
										render: fittedPageReferenceRender,
									}),
									blockKeys,
								],
								content: blockContent(args),
								editorProps: {
									attributes: {
										role: "textbox",
										"aria-multiline": "true",
										"aria-label": "Block",
									},
									handleKeyDown: (view, event) => {
										if (latest.slashOpen && SLASH_KEYS.has(event.key)) {
											event.preventDefault();
											emit({ _tag: "SlashKey", key: event.key, newId: ulid() });
											return true;
										}
										// Esc leaves the block, as in the old front.
										if (event.key === "Escape") {
											(view.dom as HTMLElement).blur();
											return true;
										}
										return false;
									},
									handleDOMEvents: {
										click: (_view, event) => {
											const ref = (event.target as HTMLElement).closest(
												"span[data-page-ref]",
											);
											const pageId = ref?.getAttribute("data-page-ref");
											// A person chip has no page behind it yet.
											if (
												!pageId ||
												ref?.getAttribute("data-ref-type") === "person"
											)
												return false;
											event.preventDefault();
											emit({ _tag: "ClickedPageRef", pageId });
											return true;
										},
									},
								},
								onUpdate: ({ editor }) => {
									detectSlash(editor);
									clearTimeout(timer);
									timer = setTimeout(() => flush(editor), SAVE_DEBOUNCE_MS);
								},
								onSelectionUpdate: ({ editor }) => detectSlash(editor),
								// What a merge or a move reads must not trail the editor.
								onBlur: ({ editor }) => flush(editor),
							}),
					),
					(editor) =>
						Effect.sync(() => {
							clearTimeout(timer);
							editor.destroy();
						}),
				);
				let seq: number | null = null;
				let content = args.content;
				yield* Stream.runForEach(changes, (next) =>
					Effect.sync(() => {
						latest = next;
						if (next.focus !== null && next.focus.seq !== seq) {
							seq = next.focus.seq;
							if (next.focus.content !== null)
								editor.commands.setContent(next.focus.content, false);
							if (next.focus.merge !== null) {
								const op = mergeBlocks(
									{ ...next, index: 0, content: editor.getHTML() },
									{
										id: "",
										type: "paragraph",
										index: 1,
										content: next.focus.merge,
									},
								);
								editor.commands.setContent(op.updateBlock.content, false);
								applyFocus(editor, { kind: "offset", offset: op.focus.offset });
								emit({
									_tag: "Edited",
									html: editor.getHTML(),
									type: detectBlockTypeFromEditor(editor),
								});
							} else applyFocus(editor, next.focus.target);
						} else if (
							next.content !== content &&
							!editor.isFocused &&
							next.content !== editor.getHTML()
						)
							// Someone else's change (an undo, a server answer): never over the caret.
							editor.commands.setContent(blockContent(next), false);
						content = next.content;
					}),
				).pipe(Effect.forkScoped);
			}),
		),
);
