import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { DbApi } from "./DbApi.ts";
import { DatabasesTag } from "./dbDomain.ts";
import { BlockSummary } from "./domain.ts";
import { NotaraApi } from "./NotaraApi.ts";

export const BlockEditorMessage = UiSchema.TaggedEnum({
	EditedBlock: {
		id: Schema.String,
		content: Schema.String,
		type: Schema.String,
	},
	/** Enter (or Mod-Enter mid-block): `before` stays, `after` is a new block. Whole HTML. */
	PressedEnter: {
		id: Schema.String,
		before: Schema.String,
		after: Schema.String,
		newType: Schema.NullOr(Schema.String),
		currentType: Schema.NullOr(Schema.String),
		newId: Schema.String,
	},
	/** Mod-Enter at the end, or the gutter's +. */
	RequestedBlockBelow: { id: Schema.String, newId: Schema.String },
	PressedBackspaceAtStart: { id: Schema.String, html: Schema.String },
	PressedDeleteAtEnd: { id: Schema.String },
	LeftBlockEdge: {
		id: Schema.String,
		dir: Schema.Literals(["prev", "next"]),
		x: Schema.NullOr(Schema.Number),
	},
	PressedTab: { id: Schema.String, direction: Schema.Literals(["in", "out"]) },
	PressedDuplicate: {
		id: Schema.String,
		html: Schema.String,
		newId: Schema.String,
	},
	PressedMoveKey: { id: Schema.String, dir: Schema.Literals(["up", "down"]) },
	TypedSlash: {
		id: Schema.String,
		query: Schema.String,
		top: Schema.Number,
		left: Schema.Number,
		stripped: Schema.String,
	},
	ClosedSlash: {},
	PressedSlashKey: { key: Schema.String, newId: Schema.String },
	HoveredSlashCommand: { index: Schema.Number },
	ClickedSlashCommand: { command: Schema.String, newId: Schema.String },
	PickedFiles: { files: Schema.Array(Schema.instanceOf(File)) },
	ClickedPageRef: { pageId: Schema.String },
	StartedBlockDrag: { id: Schema.String },
	DraggedOverBlock: { id: Schema.String },
	DroppedBlock: { id: Schema.String, targetId: Schema.String },
	EndedBlockDrag: {},
	ClickedBlockHandle: { id: Schema.String },
	/** Right-click: the menu opens at the pointer. */
	OpenedBlockMenu: { id: Schema.String, x: Schema.Number, y: Schema.Number },
	/** A database and its block (if any) are gone. */
	DeletedDatabase: { blockId: Schema.NullOr(Schema.String) },
	PressedMenuKey: { key: Schema.String, newId: Schema.String },
	HoveredMenuItem: { index: Schema.Number },
	ClickedMenuItem: { item: Schema.String, newId: Schema.String },
	ClickedOutsideMenu: {},
	ChangedBlock: { id: Schema.String, content: Schema.String },
	ToggledPdfPreview: { id: Schema.String },
	/** The "+ New block" row or the mobile button; the view mints the id. */
	ClickedNewBlock: { newId: Schema.String },
	/** The page's blocks as the server ordered them after a move. */
	MovedBlocks: { blocks: Schema.Array(BlockSummary) },
	/** The page's blocks after an upload added some. */
	UploadedFiles: { blocks: Schema.Array(BlockSummary) },
	SavedBlock: {},
	FailedSave: { error: Schema.String },
});

const failed = (e: { message: string }) =>
	BlockEditorMessage.FailedSave({ error: e.message });

export class SaveBlock extends Command.Service<SaveBlock>()(
	"notara/SaveBlock",
	{
		args: {
			id: Schema.String,
			content: Schema.String,
			/** Only when it changed (a markdown shortcut turned it into a list). */
			type: Schema.optional(Schema.String),
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id, content, type }) =>
				api.updateBlock(id, content, type).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

export class CreateBlock extends Command.Service<CreateBlock>()(
	"notara/CreateBlock",
	{
		args: {
			pageId: Schema.String,
			block: BlockSummary,
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ pageId, block }) =>
				api.createBlock({ ...block, pageId }).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** Deletes a block; the server drops its children with it. */
export class DeleteBlock extends Command.Service<DeleteBlock>()(
	"notara/DeleteBlock",
	{ args: { id: Schema.String }, success: BlockEditorMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id }) =>
				api.deleteBlock(id).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** Asks first (the old front's window.confirm), then drops the database and its block. */
export class DeleteDatabase extends Command.Service<DeleteDatabase>()(
	"notara/DeleteDatabase",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			name: Schema.String,
			blockId: Schema.NullOr(Schema.String),
		},
		success: BlockEditorMessage,
		invalidates: () => [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			const db = yield* DbApi;
			return ({ workspaceId, databaseId, name, blockId }) =>
				Effect.gen(function* () {
					const sure = globalThis.confirm?.(
						`Delete database "${name}"? It can be restored from Trash.`,
					);
					if (sure !== true) return BlockEditorMessage.SavedBlock();
					yield* db.deleteDatabase(workspaceId, databaseId);
					if (blockId !== null) yield* api.deleteBlock(blockId);
					return BlockEditorMessage.DeletedDatabase({ blockId });
				}).pipe(
					Effect.match({ onSuccess: (message) => message, onFailure: failed }),
				);
		}),
	);
}

export class ReparentBlock extends Command.Service<ReparentBlock>()(
	"notara/ReparentBlock",
	{
		args: { id: Schema.String, direction: Schema.Literals(["in", "out"]) },
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id, direction }) =>
				api.reparentBlock(id, direction).pipe(
					Effect.match({
						onSuccess: (blocks) => BlockEditorMessage.MovedBlocks({ blocks }),
						onFailure: failed,
					}),
				);
		}),
	);
}

export class MoveBlock extends Command.Service<MoveBlock>()(
	"notara/MoveBlock",
	{
		args: {
			id: Schema.String,
			targetId: Schema.String,
			position: Schema.Literals(["before", "after"]),
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ id, targetId, position }) =>
				api.moveBlock(id, targetId, position).pipe(
					Effect.match({
						onSuccess: (blocks) => BlockEditorMessage.MovedBlocks({ blocks }),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** Uploads files (the server adds a block each), then reads the page's blocks. */
export class UploadFiles extends Command.Service<UploadFiles>()(
	"notara/UploadFiles",
	{
		args: {
			workspaceId: Schema.String,
			pageId: Schema.String,
			files: Schema.Array(Schema.instanceOf(File)),
		},
		success: BlockEditorMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ workspaceId, pageId, files }) =>
				Effect.forEach(files, (file) => api.uploadFile(pageId, file)).pipe(
					Effect.andThen(api.blocks(workspaceId, pageId)),
					Effect.match({
						onSuccess: (blocks) => BlockEditorMessage.UploadedFiles({ blocks }),
						onFailure: failed,
					}),
				);
		}),
	);
}

/** /database: an Untitled database, shown after the page's blocks as in the app. */
export class CreateDatabase extends Command.Service<CreateDatabase>()(
	"notara/CreateDatabase",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: BlockEditorMessage,
		invalidates: () => [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const db = yield* DbApi;
			return ({ workspaceId, pageId }) =>
				db.createDatabase(workspaceId, pageId).pipe(
					Effect.match({
						onSuccess: () => BlockEditorMessage.SavedBlock(),
						onFailure: failed,
					}),
				);
		}),
	);
}
