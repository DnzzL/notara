import { Schema } from "effect";
import type { Component } from "effect/ui";
import type { BlockEditorMessage } from "./BlockEditorCommands.ts";
import { FocusRequest } from "./BlockHost.ts";
import { BlockSummary } from "./domain.ts";
import type { WorkspaceContext } from "./WorkspaceContext.ts";

export const Slash = Schema.Struct({
	blockId: Schema.String,
	query: Schema.String,
	top: Schema.Number,
	left: Schema.Number,
	/** The block without its `/query`. */
	stripped: Schema.String,
	active: Schema.Number,
});

export const BlockMenu = Schema.Struct({
	blockId: Schema.String,
	active: Schema.Number,
	/** Where a right-click opened it; null for the handle's, which sits beside the row. */
	at: Schema.NullOr(Schema.Struct({ x: Schema.Number, y: Schema.Number })),
});

export const Focus = Schema.Struct({
	blockId: Schema.String,
	request: FocusRequest,
});

export const BlockEditorProps = Schema.Struct({
	pageId: Schema.String,
	blocks: Schema.Array(BlockSummary),
	/** The page's databases: those no block points at follow the blocks, as in the old front. */
	databases: Schema.optional(
		Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String })),
	),
});

export const BlockEditorModel = Schema.Struct({
	blocks: Schema.Array(BlockSummary),
	/** The last caret request, and the block it is for. */
	focus: Schema.NullOr(Focus),
	slash: Schema.NullOr(Slash),
	menu: Schema.NullOr(BlockMenu),
	dragging: Schema.NullOr(Schema.String),
	dropOver: Schema.NullOr(Schema.String),
	pdfPreviews: Schema.Array(Schema.String),
	error: Schema.NullOr(Schema.String),
});
export type Model = typeof BlockEditorModel.Type;
export type Message = typeof BlockEditorMessage.Type;
/** The `$` the update helpers below take. */
export type Step = Component.Update<
	Model,
	Message,
	never,
	typeof BlockEditorProps.Type,
	Record<never, never>,
	Message,
	{ ws: typeof WorkspaceContext }
>;

export const focusOn = (
	model: Model,
	blockId: string,
	target: FocusRequest["target"],
	content: string | null = null,
	merge: string | null = null,
) => ({
	blockId,
	request: {
		seq: (model.focus?.request.seq ?? 0) + 1,
		target,
		content,
		merge,
	},
});
