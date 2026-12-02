import { HtmlFiles } from "effect/ui/html";
import {
	BlockEditorMessage,
	CreateBlock,
	CreateDatabase,
	DeleteBlock,
	DeleteDatabase,
	MoveBlock,
	SaveBlock,
} from "./BlockEditorCommands.ts";
import { focusOn, type Step } from "./BlockEditorModel.ts";
import type { HostEvent } from "./BlockHost.ts";
import {
	type Block,
	insertAt,
	parentForInsertAfter,
	subtreeOf,
} from "./blockList.ts";
import { SLASH_COMMANDS } from "./components/blockTypes.ts";
import { defaultContentForType } from "./components/editorSchema.ts";
import { stepTarget } from "./lib/blockDocument.ts";

/** `fromId` disappears into `intoId`; that block's editor joins them (see FocusRequest). */
export const mergeInto = (
	$: Step,
	intoId: string,
	fromId: string,
	html: string,
) =>
	$.evolve({
		blocks: $.model.blocks.filter((b) => b.id !== fromId),
		focus: focusOn($.model, intoId, { kind: "end" }, null, html),
	}).run(DeleteBlock.make({ id: fromId }));

/** A new block right after `current`, inside it when it has children. */
export const insertBelow = (
	$: Step,
	current: Block,
	block: { id: string; type: string; content: string; focus: boolean },
) => {
	const created = {
		id: block.id,
		type: block.type,
		content: block.content,
		index: current.index + 1,
		parentId: parentForInsertAfter($.model.blocks, current.id),
	};
	return $.evolve({
		blocks: insertAt($.model.blocks, created),
		focus: block.focus
			? focusOn($.model, created.id, { kind: "start" })
			: $.model.focus,
	}).run(CreateBlock.make({ pageId: $.props.pageId, block: created }));
};

/**
 * Cmd+D and the menu's Duplicate: a copy with the same type, content and
 * parent, after the block's subtree (the old front's duplicateBlock): right
 * after the block, its children would be drawn under the copy.
 */
export const duplicate = (
	$: Step,
	id: string,
	html: string | null,
	newId: string,
) => {
	const current = $.model.blocks.find((b) => b.id === id);
	if (current === undefined || current.type === "database") return $.model;
	const tree = subtreeOf($.model.blocks, id);
	const last = Math.max(
		...$.model.blocks.filter((b) => tree.has(b.id)).map((b) => b.index),
	);
	const created = {
		id: newId,
		type: current.type,
		content: html ?? current.content,
		index: last + 1,
		parentId: current.parentId,
	};
	return $.evolve({
		blocks: insertAt($.model.blocks, created),
		menu: null,
	}).run(CreateBlock.make({ pageId: $.props.pageId, block: created }));
};

/** Cmd+Shift+↑/↓: past the neighbouring sibling, subtree and all. */
export const step = ($: Step, id: string, dir: "up" | "down") => {
	const target = stepTarget($.model.blocks, id, dir);
	const done = $.evolve({ menu: null });
	return target === null ? done : done.run(MoveBlock.make({ id, ...target }));
};

export const runMenu = (
	$: Step,
	blockId: string,
	item: string,
	newId: string,
) => {
	switch (item) {
		case "duplicate":
			return duplicate($, blockId, null, newId);
		case "move-up":
			return step($, blockId, "up");
		case "move-down":
			return step($, blockId, "down");
		case "delete": {
			const gone = subtreeOf($.model.blocks, blockId);
			return $.evolve({
				blocks: $.model.blocks.filter((b) => !gone.has(b.id)),
				menu: null,
			}).run(DeleteBlock.make({ id: blockId }));
		}
		case "delete-database": {
			const inline = $.model.blocks.find((b) => b.id === blockId);
			const databaseId = inline?.content ?? blockId.slice("db-".length);
			return $.evolve({ menu: null }).run(
				DeleteDatabase.make({
					workspaceId: $.reads.ws.workspace.id,
					databaseId,
					name:
						($.props.databases ?? []).find((d) => d.id === databaseId)?.name ||
						"Untitled",
					blockId: inline?.id ?? null,
				}),
			);
		}
	}
	return $.evolve({ menu: null });
};

/**
 * A picked slash command. One that fills a block replaces this one in place
 * (the old front replaces the whole block); the others take the `/query` out
 * and add their block, database or upload after it.
 */
export const runSlash = ($: Step, command: string, newId: string) => {
	const slash = $.model.slash;
	const current = $.model.blocks.find((b) => b.id === slash?.blockId);
	const def = SLASH_COMMANDS.find((c) => c.id === command);
	if (slash === null || current === undefined || def === undefined)
		return $.evolve({ slash: null });
	const content = def.defaultContent ?? slash.stripped;
	const kept = $.evolve({
		slash: null,
		blocks: $.model.blocks.map((b) =>
			b.id === current.id ? { ...b, content } : b,
		),
		focus: focusOn($.model, current.id, { kind: "end" }, content),
	});
	const save = SaveBlock.make({ id: current.id, content });
	if (def.defaultContent !== null) return kept.run(save);
	switch (command) {
		case "database":
			return kept.run(
				save,
				CreateDatabase.make({
					workspaceId: $.reads.ws.workspace.id,
					pageId: $.props.pageId,
				}),
			);
		case "image":
		case "file":
			return kept.run(
				save,
				HtmlFiles.pick((picked) => BlockEditorMessage.PickedFiles(picked), {
					multiple: true,
				}),
			);
	}
	// divider, pageLink, people, viewReference: a block of that type below.
	const created = {
		id: newId,
		type: command,
		content: defaultContentForType(command),
		index: current.index + 1,
		parentId: parentForInsertAfter($.model.blocks, current.id),
	};
	return kept
		.evolve({ blocks: (blocks) => insertAt(blocks, created) })
		.run(save, CreateBlock.make({ pageId: $.props.pageId, block: created }));
};

/** The host's facts, as this component's messages. */
export const fromHost = (id: string, event: HostEvent) => {
	switch (event._tag) {
		case "Edited":
			return BlockEditorMessage.EditedBlock({
				id,
				content: event.html,
				type: event.type,
			});
		case "Split":
			return BlockEditorMessage.PressedEnter({
				id,
				before: event.before,
				after: event.after,
				newType: event.newType,
				currentType: event.currentType,
				newId: event.newId,
			});
		case "InsertedAfter":
			return BlockEditorMessage.RequestedBlockBelow({ id, newId: event.newId });
		case "MergedBack":
			return BlockEditorMessage.PressedBackspaceAtStart({
				id,
				html: event.html,
			});
		case "MergedForward":
			return BlockEditorMessage.PressedDeleteAtEnd({ id });
		case "LeftEdge":
			return BlockEditorMessage.LeftBlockEdge({
				id,
				dir: event.dir,
				x: event.x,
			});
		case "Reparented":
			return BlockEditorMessage.PressedTab({ id, direction: event.direction });
		case "Duplicated":
			return BlockEditorMessage.PressedDuplicate({
				id,
				html: event.html,
				newId: event.newId,
			});
		case "Stepped":
			return BlockEditorMessage.PressedMoveKey({ id, dir: event.dir });
		case "SlashTyped":
			return BlockEditorMessage.TypedSlash({
				id,
				query: event.query,
				top: event.top,
				left: event.left,
				stripped: event.stripped,
			});
		case "SlashGone":
			return BlockEditorMessage.ClosedSlash();
		case "SlashKey":
			return BlockEditorMessage.PressedSlashKey({
				key: event.key,
				newId: event.newId,
			});
		case "ClickedPageRef":
			return BlockEditorMessage.ClickedPageRef({ pageId: event.pageId });
	}
};
