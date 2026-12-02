// Types for the TipTap pieces of packages/app reused as-is (imported at
// runtime through the "#…" aliases in package.json). Declarations, not
// imports: type-checking those files here would drag in React node views and
// apply this package's tsconfig to packages/app code. Same trick as
// rpc-client.d.ts.
declare module "#editor-schema" {
	export function sharedExtensions(blockType: string): Array<any>;
	export function defaultContentForType(type: string): string;
	export function blockContent(block: {
		type: string;
		content: string;
	}): string;
}

declare module "#block-editing" {
	import type { Editor } from "@tiptap/core";
	export function splitInlineHTML(
		editor: Editor,
		pos: number,
	): { before: string; after: string };
	export function extractInlineHTML(html: string): string;
	export type FocusTarget =
		| { kind: "start" }
		| { kind: "end" }
		| { kind: "offset"; offset: number }
		| { kind: "column"; x: number; edge: "top" | "bottom" };
	export function applyFocus(editor: Editor, target: FocusTarget): void;
}

declare module "#block-types" {
	export function wrapInlineHTML(type: string, inner: string): string;
	export function blockTypeFromHtml(html: string): string;
	export const SLASH_COMMANDS: ReadonlyArray<{
		id: string;
		icon: string;
		name: string;
		shortcut: string;
		defaultContent: string | null;
	}>;
}

declare module "#block-navigation" {
	import type { Editor, Extension } from "@tiptap/core";
	export interface BlockNavigationCallbacks {
		navigate?: (dir: "prev" | "next", x?: number) => boolean;
		mergeWithPrevious?: () => void;
		mergeWithNext?: () => boolean;
		splitBlock?: (
			beforeContent: string,
			afterContent: string,
			newBlockType?: string,
			currentType?: string,
		) => void;
		reparent?: (direction: "in" | "out") => void;
		insertBlockAfter?: () => void;
		updateBlock?: (id: string, content: string, type?: string) => void;
	}
	export function detectBlockTypeFromEditor(editor: Editor): string;
	export const BlockNavigationExtension: Extension<{
		blockId: string;
		callbacks: BlockNavigationCallbacks;
	}>;
}

declare module "#page-reference" {
	import type { Extension } from "@tiptap/core";
	export const PageReferenceExtension: Extension<{
		items: (query: string) => ReadonlyArray<unknown>;
		render: () => object;
	}>;
}

declare module "#page-reference-menu" {
	export function createPageReferenceRender(): {
		onStart(props: unknown): void;
		onUpdate(props: unknown): void;
		onKeyDown(props: { event: KeyboardEvent }): boolean;
		onExit(): void;
	};
}

declare module "#block-document" {
	export interface BlockLike {
		id: string;
		type: string;
		content: string;
		index: number;
		parentId?: string | null;
	}
	export interface SplitOperation {
		updateBlock: { id: string; content: string; type?: string | undefined };
		insertBlock: {
			id: string;
			type: string;
			content: string;
			index: number;
			parentId: string | null;
		};
		focus: { blockId: string };
	}
	export interface MergeOperation {
		updateBlock: { id: string; content: string };
		deleteBlockId: string;
		focus: { blockId: string; offset: number };
	}
	export function splitBlock(
		current: BlockLike,
		beforeContent: string,
		afterContent: string,
		newBlockId: string,
		newBlockType?: string,
		currentType?: string,
		parentId?: string | null,
	): SplitOperation;
	export function mergeBlocks(
		prev: BlockLike,
		current: BlockLike,
	): MergeOperation;
	export function blockDepths(
		blocks: ReadonlyArray<{ id: string; parentId?: string | null }>,
	): Map<string, number>;
	export function reparentChanges(
		blocks: ReadonlyArray<{
			id: string;
			index: number;
			parentId?: string | null;
		}>,
		id: string,
		direction: "in" | "out",
	): Map<string, string | null>;
	export function stepTarget(
		blocks: ReadonlyArray<{
			id: string;
			index: number;
			parentId?: string | null;
		}>,
		id: string,
		direction: "up" | "down",
	): { targetId: string; position: "before" | "after" } | null;
	export function computeNumberedRunIndices(
		blocks: ReadonlyArray<{
			id: string;
			type: string;
			parentId?: string | null;
		}>,
	): Map<string, number>;
}
