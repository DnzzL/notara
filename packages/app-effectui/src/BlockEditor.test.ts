import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { HtmlLocator } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import {
	AttachBlockEditor,
	BlockEditorMessage,
	BlockEditorNoDeps,
	CreateBlock,
	DeleteBlock,
	DeleteDatabase,
	dropPosition,
	MoveBlock,
	parentForInsertAfter,
	ReparentBlock,
	SaveBlock,
	slashMatches,
} from "./BlockEditor.ts";
import { slashQuery } from "./BlockHost.ts";
import { DbApi } from "./DbApi.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { workspaceScene, workspaceStory } from "./testWorkspace.ts";

const block = (
	id: string,
	type: string,
	content: string,
	index: number,
	parentId: string | null = null,
) => ({ id, type, content, parentId, index });

const props = (blocks: ReadonlyArray<ReturnType<typeof block>>) => ({
	pageId: "p1",
	blocks,
});

/** The host args for a text block nobody asked the caret for. */
const host = (
	b: ReturnType<typeof block>,
	edges: { hasPrev: boolean; hasNext: boolean },
	slashOpen = false,
) =>
	AttachBlockEditor({
		id: b.id,
		type: b.type,
		content: b.content,
		focus: null,
		...edges,
		slashOpen,
	});

const alone = { hasPrev: false, hasNext: false };

describe("BlockEditor: what the view asks of the host", () => {
	it.effect(
		"one editor host per text block; other types get their renderer",
		() =>
			Effect.gen(function* () {
				const title = block("b1", "heading1", "<h1>Title</h1>", 0);
				(yield* workspaceScene(
					BlockEditorNoDeps,
					props([block("b2", "divider", "", 1), title]),
				))
					.expectMount(host(title, { hasPrev: false, hasNext: true }))
					.expect(Locator.tag("hr"))
					.toHaveCount(1);
			}),
	);

	it.effect("numbered items count their run, as the app's list counter", () =>
		Effect.gen(function* () {
			const blocks = [
				block("a", "numberedList", "<ol><li><p>a</p></li></ol>", 0),
				block("b", "numberedList", "<ol><li><p>b</p></li></ol>", 1),
				block("c", "paragraph", "<p>c</p>", 2),
				block("d", "numberedList", "<ol><li><p>d</p></li></ol>", 3),
			];
			const scene = yield* workspaceScene(BlockEditorNoDeps, props(blocks));
			blocks.forEach((b, i) =>
				scene.expectMount(
					host(b, { hasPrev: i > 0, hasNext: i < blocks.length - 1 }),
				),
			);
			scene
				.expect(Locator.attr("style", "--numbered-run:2"))
				.toHaveCount(1)
				.expect(Locator.attr("style", "--numbered-run:1"))
				.toHaveCount(2);
		}),
	);

	it.effect("a nested block is indented 24px per level, as in the app", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(
				BlockEditorNoDeps,
				props([
					block("a", "divider", "", 0),
					block("b", "divider", "", 1, "a"),
					block("c", "divider", "", 2, "b"),
				]),
			))
				.expect(Locator.attr("style", "margin-left:24px"))
				.toHaveCount(1)
				.expect(Locator.attr("style", "margin-left:48px"))
				.toHaveCount(1);
		}),
	);

	it.effect("the New block row and the mobile button both create a block", () =>
		Effect.gen(function* () {
			for (const name of ["New block", "Add block"])
				(yield* workspaceScene(
					BlockEditorNoDeps,
					props([block("b1", "divider", "", 0)]),
				))
					.click(HtmlLocator.role("button", { name }))
					.resolve(CreateBlock, BlockEditorMessage.SavedBlock())
					// The new block gets its own editor, and typing in it saves.
					.mounted(AttachBlockEditor, {
						_tag: "Edited",
						html: "<p>x</p>",
						type: "paragraph",
					})
					.resolve(SaveBlock, BlockEditorMessage.SavedBlock());
		}),
	);

	it.effect(
		"an empty page offers one button that creates its first block",
		() =>
			Effect.gen(function* () {
				(yield* workspaceScene(BlockEditorNoDeps, props([])))
					.expect(HtmlLocator.role("button"))
					.toHaveCount(1)
					.click(HtmlLocator.role("button", { name: /This page is empty/ }))
					.resolve(CreateBlock, BlockEditorMessage.SavedBlock())
					.mounted(AttachBlockEditor, {
						_tag: "Edited",
						html: "<p>x</p>",
						type: "paragraph",
					})
					.resolve(SaveBlock, BlockEditorMessage.SavedBlock());
			}),
	);

	it.effect("typing / opens the app's block menu; a pick adds that block", () =>
		Effect.gen(function* () {
			const b1 = block("b1", "paragraph", "<p>/</p>", 0);
			(yield* workspaceScene(BlockEditorNoDeps, props([b1])))
				.expectMount(host(b1, alone))
				.mounted(host(b1, alone), {
					_tag: "SlashTyped",
					query: "",
					top: 10,
					left: 10,
					stripped: "<p></p>",
				})
				// The host now hands the menu's keys to the Model.
				.expectMount(host(b1, alone, true))
				.expect(HtmlLocator.role("option"))
				.toHaveCount(slashMatches("").length)
				.click(HtmlLocator.role("option", { name: /Divider/ }))
				.resolve(SaveBlock, BlockEditorMessage.SavedBlock())
				.resolve(CreateBlock, BlockEditorMessage.SavedBlock())
				.expect(Locator.tag("hr"))
				.toHaveCount(1)
				.expect(HtmlLocator.role("option"))
				.toHaveCount(0);
		}),
	);

	it.effect("the handle opens the block menu; Delete deletes the block", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(
				BlockEditorNoDeps,
				props([block("b1", "divider", "", 0), block("b2", "divider", "", 1)]),
			))
				.click(
					Locator.inside(
						Locator.attr("data-block-id", "b2"),
						HtmlLocator.role("button", { name: "Block options" }),
					),
				)
				.expect(HtmlLocator.role("menuitem", { name: /Move down/ }))
				.toHaveAttribute("disabled", "")
				.click(HtmlLocator.role("menuitem", { name: /Delete/ }))
				.resolve(DeleteBlock, BlockEditorMessage.SavedBlock())
				.expect(Locator.tag("hr"))
				.toHaveCount(1)
				.expect(HtmlLocator.role("menu"))
				.toHaveCount(0);
		}),
	);

	// the old front hides the box when the page holds a database.
	it.effect("a page holding only a database is not called empty", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BlockEditorNoDeps, {
				...props([]),
				databases: [{ id: "d1", name: "Tasks" }],
			}))
				.expect(Locator.text("This page is empty"))
				.toBeAbsent();
		}),
	);
});

describe("BlockEditor: what the Model does with the host's facts", () => {
	it.effect("an edit is kept and saved; a changed type is saved with it", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(
				BlockEditorNoDeps,
				props([block("b1", "paragraph", "<p>a</p>", 0)]),
			);
			story
				.send(
					BlockEditorMessage.EditedBlock({
						id: "b1",
						content: "<p>ab</p>",
						type: "paragraph",
					}),
				)
				.expectExact(SaveBlock.make({ id: "b1", content: "<p>ab</p>" }))
				.resolve(SaveBlock, BlockEditorMessage.SavedBlock())
				.send(
					BlockEditorMessage.EditedBlock({
						id: "b1",
						content: "<ul><li><p>ab</p></li></ul>",
						type: "bulletList",
					}),
				)
				.expectExact(
					SaveBlock.make({
						id: "b1",
						content: "<ul><li><p>ab</p></li></ul>",
						type: "bulletList",
					}),
				)
				.resolve(SaveBlock, BlockEditorMessage.SavedBlock());
			assert.strictEqual(story.model.blocks[0]?.type, "bulletList");
		}),
	);

	it.effect(
		"Enter splits: before stays, after becomes a new block with the caret",
		() =>
			Effect.gen(function* () {
				const story = yield* workspaceStory(
					BlockEditorNoDeps,
					props([
						block("b1", "heading1", "<h1>Hello world</h1>", 0),
						block("b2", "paragraph", "<p>next</p>", 1),
					]),
				);
				story
					.send(
						BlockEditorMessage.PressedEnter({
							id: "b1",
							before: "<h1>Hello</h1>",
							after: "<p> world</p>",
							newType: "paragraph",
							currentType: "heading1",
							newId: "n1",
						}),
					)
					.expectExact(
						SaveBlock.make({ id: "b1", content: "<h1>Hello</h1>" }),
						CreateBlock.make({
							pageId: "p1",
							block: block("n1", "paragraph", "<p> world</p>", 1),
						}),
					)
					.resolve(SaveBlock, BlockEditorMessage.SavedBlock())
					.resolve(CreateBlock, BlockEditorMessage.SavedBlock());
				assert.deepStrictEqual(
					story.model.blocks.map((b) => [b.id, b.index]),
					[
						["b1", 0],
						["n1", 1],
						["b2", 2],
					],
				);
				assert.deepStrictEqual(story.model.focus?.blockId, "n1");
				assert.deepStrictEqual(story.model.focus?.request.target, {
					kind: "start",
				});
			}),
	);

	it.effect(
		"a split under a parent with children lands as its first child",
		() =>
			Effect.gen(function* () {
				const blocks = [
					block("a", "paragraph", "<p>a</p>", 0),
					block("b", "paragraph", "<p>b</p>", 1, "a"),
				];
				assert.strictEqual(parentForInsertAfter(blocks, "a"), "a");
				assert.strictEqual(parentForInsertAfter(blocks, "b"), "a");
				const story = yield* workspaceStory(BlockEditorNoDeps, props(blocks));
				story
					.send(
						BlockEditorMessage.RequestedBlockBelow({ id: "a", newId: "n1" }),
					)
					.expectExact(
						CreateBlock.make({
							pageId: "p1",
							block: block("n1", "paragraph", "<p></p>", 1, "a"),
						}),
					)
					.resolve(CreateBlock, BlockEditorMessage.SavedBlock());
			}),
	);

	it.effect(
		"Backspace at the start merges into the block above, with the caret at the seam",
		() =>
			Effect.gen(function* () {
				const story = yield* workspaceStory(
					BlockEditorNoDeps,
					props([
						block("a", "paragraph", "<p>one</p>", 0),
						block("b", "paragraph", "<p>two</p>", 1),
					]),
				);
				story
					.send(
						BlockEditorMessage.PressedBackspaceAtStart({
							id: "b",
							html: "<p>two!</p>",
						}),
					)
					.expectExact(DeleteBlock.make({ id: "b" }))
					.resolve(DeleteBlock, BlockEditorMessage.SavedBlock());
				assert.deepStrictEqual(
					story.model.blocks.map((b) => b.id),
					["a"],
				);
				// The host of "a" joins the live HTML (the old front's mergeBlocks).
				assert.strictEqual(story.model.focus?.blockId, "a");
				assert.strictEqual(story.model.focus?.request.merge, "<p>two!</p>");
			}),
	);

	it.effect("no merge away a block with children, or into a divider", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(
				BlockEditorNoDeps,
				props([
					block("a", "divider", "", 0),
					block("b", "paragraph", "<p>b</p>", 1),
					block("c", "paragraph", "<p>c</p>", 2, "b"),
				]),
			);
			story
				.send(
					BlockEditorMessage.PressedBackspaceAtStart({
						id: "b",
						html: "<p>b</p>",
					}),
				)
				.expectExact()
				.send(
					BlockEditorMessage.PressedBackspaceAtStart({
						id: "c",
						html: "<p>c</p>",
					}),
				)
				.expectExact(DeleteBlock.make({ id: "c" }))
				.resolve(DeleteBlock, BlockEditorMessage.SavedBlock());
			assert.strictEqual(story.model.blocks.length, 2);
		}),
	);

	it.effect(
		"Tab nests under the previous sibling at once; the server's order wins after",
		() =>
			Effect.gen(function* () {
				const story = yield* workspaceStory(
					BlockEditorNoDeps,
					props([
						block("a", "paragraph", "<p>a</p>", 0),
						block("b", "paragraph", "<p>b</p>", 1),
					]),
				);
				story
					.send(BlockEditorMessage.PressedTab({ id: "b", direction: "in" }))
					.expectExact(ReparentBlock.make({ id: "b", direction: "in" }));
				assert.strictEqual(story.model.blocks[1]?.parentId, "a");
				// The answer carries the server's saved content; the Model's is newer.
				story.resolve(
					ReparentBlock,
					BlockEditorMessage.MovedBlocks({
						blocks: [
							block("a", "paragraph", "<p>old</p>", 0),
							block("b", "paragraph", "<p>b</p>", 1, "a"),
						],
					}),
				);
				assert.deepStrictEqual(
					story.model.blocks.map((b) => [b.content, b.parentId]),
					[
						["<p>a</p>", null],
						["<p>b</p>", "a"],
					],
				);
			}),
	);

	it.effect("Cmd+Shift+↓ moves past the next sibling; Cmd+D copies below", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(
				BlockEditorNoDeps,
				props([
					block("a", "paragraph", "<p>a</p>", 0),
					block("b", "paragraph", "<p>b</p>", 1),
				]),
			);
			story
				.send(BlockEditorMessage.PressedMoveKey({ id: "a", dir: "down" }))
				.expectExact(
					MoveBlock.make({ id: "a", targetId: "b", position: "after" }),
				)
				.resolve(
					MoveBlock,
					BlockEditorMessage.MovedBlocks({
						blocks: [
							block("b", "paragraph", "<p>b</p>", 0),
							block("a", "paragraph", "<p>a</p>", 1),
						],
					}),
				)
				.send(BlockEditorMessage.PressedMoveKey({ id: "a", dir: "down" }))
				.expectExact()
				.send(
					BlockEditorMessage.PressedDuplicate({
						id: "b",
						html: "<p>b2</p>",
						newId: "n1",
					}),
				)
				.resolve(CreateBlock, BlockEditorMessage.SavedBlock());
			assert.deepStrictEqual(
				story.model.blocks.map((b) => b.content),
				["<p>b</p>", "<p>b2</p>", "<p>a</p>"],
			);
		}),
	);

	it.effect(
		"a block dropped on another moves after it going down, before going up",
		() =>
			Effect.gen(function* () {
				const blocks = [
					block("a", "paragraph", "<p>a</p>", 0),
					block("b", "paragraph", "<p>b</p>", 1),
					block("c", "paragraph", "<p>c</p>", 2),
				];
				assert.strictEqual(dropPosition(blocks, "a", "c"), "after");
				assert.strictEqual(dropPosition(blocks, "c", "a"), "before");
				assert.strictEqual(dropPosition(blocks, "b", "b"), null);
				const story = yield* workspaceStory(BlockEditorNoDeps, props(blocks));
				story
					.send(BlockEditorMessage.StartedBlockDrag({ id: "c" }))
					.send(BlockEditorMessage.DraggedOverBlock({ id: "a" }))
					.send(BlockEditorMessage.DroppedBlock({ id: "c", targetId: "a" }))
					.expectExact(
						MoveBlock.make({ id: "c", targetId: "a", position: "before" }),
					)
					.resolve(MoveBlock, BlockEditorMessage.MovedBlocks({ blocks }));
				assert.strictEqual(story.model.dragging, null);
			}),
	);

	it.effect("Duplicate puts the copy after the block's children", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(
				BlockEditorNoDeps,
				props([
					block("a", "paragraph", "<p>a</p>", 0),
					block("c", "paragraph", "<p>c</p>", 1, "a"),
					block("d", "paragraph", "<p>d</p>", 2),
				]),
			);
			story
				.send(BlockEditorMessage.ClickedBlockHandle({ id: "a" }))
				.send(
					BlockEditorMessage.ClickedMenuItem({
						item: "duplicate",
						newId: "n1",
					}),
				)
				.expectExact(
					CreateBlock.make({
						pageId: "p1",
						block: block("n1", "paragraph", "<p>a</p>", 2),
					}),
				)
				.resolve(CreateBlock, BlockEditorMessage.SavedBlock());
			assert.deepStrictEqual(
				story.model.blocks.map((b) => [b.id, b.parentId]),
				[
					["a", null],
					["c", "a"],
					["n1", null],
					["d", null],
				],
			);
		}),
	);

	it.effect("a block whose create is in flight survives a move's answer", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(
				BlockEditorNoDeps,
				props([
					block("a", "paragraph", "<p>a</p>", 0),
					block("b", "paragraph", "<p>b</p>", 1),
				]),
			);
			story
				.send(BlockEditorMessage.PressedTab({ id: "b", direction: "in" }))
				.expectExact(ReparentBlock.make({ id: "b", direction: "in" }))
				.keepPending(ReparentBlock)
				.send(BlockEditorMessage.RequestedBlockBelow({ id: "b", newId: "n1" }))
				.expectHas(
					CreateBlock.make({
						pageId: "p1",
						block: block("n1", "paragraph", "<p></p>", 2, "a"),
					}),
				)
				.resolve(
					ReparentBlock,
					BlockEditorMessage.MovedBlocks({
						blocks: [
							block("a", "paragraph", "<p>a</p>", 0),
							block("b", "paragraph", "<p>b</p>", 1, "a"),
						],
					}),
				)
				.resolve(CreateBlock, BlockEditorMessage.SavedBlock());
			assert.deepStrictEqual(
				story.model.blocks.map((b) => b.id),
				["a", "b", "n1"],
			);
		}),
	);

	it.effect(
		"slash menu keys: arrows move, Enter on Callout fills the block in place",
		() =>
			Effect.gen(function* () {
				const story = yield* workspaceStory(
					BlockEditorNoDeps,
					props([block("b1", "paragraph", "<p>/c</p>", 0)]),
				);
				const matches = slashMatches("c");
				const callout = matches.findIndex((c) => c.id === "callout");
				story.send(
					BlockEditorMessage.TypedSlash({
						id: "b1",
						query: "c",
						top: 0,
						left: 0,
						stripped: "<p></p>",
					}),
				);
				for (let i = 0; i < callout; i++)
					story.send(
						BlockEditorMessage.PressedSlashKey({
							key: "ArrowDown",
							newId: "n1",
						}),
					);
				const content = matches[callout]?.defaultContent ?? "";
				story
					.send(
						BlockEditorMessage.PressedSlashKey({ key: "Enter", newId: "n1" }),
					)
					.expectExact(SaveBlock.make({ id: "b1", content }))
					.resolve(SaveBlock, BlockEditorMessage.SavedBlock());
				assert.strictEqual(story.model.slash, null);
				// The focused editor gets the content through the caret request.
				assert.strictEqual(story.model.focus?.request.content, content);
			}),
	);

	it.effect("a refused save surfaces in the Model, not silently", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(
				BlockEditorNoDeps,
				props([block("b1", "paragraph", "<p>a</p>", 0)]),
			);
			story
				.send(
					BlockEditorMessage.EditedBlock({
						id: "b1",
						content: "<p>x</p>",
						type: "paragraph",
					}),
				)
				.expectExact(SaveBlock.make({ id: "b1", content: "<p>x</p>" }))
				.resolve(SaveBlock, BlockEditorMessage.FailedSave({ error: "locked" }));
			assert.strictEqual(story.model.error, "locked");
		}),
	);
});

describe("BlockEditor: the host's slash rule (the old front's)", () => {
	it("a / after a space or at the start opens; inside a word it doesn't", () => {
		assert.strictEqual(slashQuery("/"), "");
		assert.strictEqual(slashQuery("hello /call"), "call");
		assert.strictEqual(slashQuery("and/or"), null);
		assert.strictEqual(slashQuery("/a b"), null);
		assert.deepStrictEqual(
			slashMatches("page").map((c) => c.id),
			["pageLink"],
		);
	});
});

describe("BlockEditor: the database menu", () => {
	const tasks = { id: "d1", name: "Tasks" };
	const withDb = {
		...props([block("b1", "divider", "", 0), block("b2", "database", "d1", 1)]),
		databases: [tasks, { id: "d2", name: "Loose" }],
	};

	it.effect("a database's handle menu holds only Delete database", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BlockEditorNoDeps, withDb))
				.click(
					Locator.inside(
						Locator.attr("data-block-id", "b2"),
						HtmlLocator.role("button", { name: "Block options" }),
					),
				)
				.expect(HtmlLocator.role("menuitem"))
				.toHaveCount(1)
				.expect(HtmlLocator.role("menuitem", { name: /Delete database/ }))
				.toExist()
				// the old front's separator only sits between ordinary entries and a danger one.
				.expect(
					Locator.inside(
						HtmlLocator.role("menu"),
						HtmlLocator.role("separator"),
					),
				)
				.toHaveCount(0);
		}),
	);

	it.effect("a database with no block gets a row and the same menu", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(BlockEditorNoDeps, withDb);
			story
				.send(BlockEditorMessage.ClickedBlockHandle({ id: "db-d2" }))
				.send(
					BlockEditorMessage.ClickedMenuItem({
						item: "delete-database",
						newId: "n",
					}),
				)
				.expectExact(
					DeleteDatabase.make({
						workspaceId: "w1",
						databaseId: "d2",
						name: "Loose",
						blockId: null,
					}),
				)
				.resolve(
					DeleteDatabase,
					BlockEditorMessage.DeletedDatabase({ blockId: null }),
				);
			assert.strictEqual(story.model.menu, null);
		}),
	);

	it.effect("deleting an inline database drops its block", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(BlockEditorNoDeps, withDb);
			story
				.send(BlockEditorMessage.ClickedBlockHandle({ id: "b2" }))
				.send(BlockEditorMessage.PressedMenuKey({ key: "Enter", newId: "n" }))
				.expectExact(
					DeleteDatabase.make({
						workspaceId: "w1",
						databaseId: "d1",
						name: "Tasks",
						blockId: "b2",
					}),
				)
				.resolve(
					DeleteDatabase,
					BlockEditorMessage.DeletedDatabase({ blockId: "b2" }),
				);
			assert.deepStrictEqual(
				story.model.blocks.map((b) => b.id),
				["b1"],
			);
		}),
	);

	it.effect("the command deletes only after a yes", () =>
		Effect.gen(function* () {
			const calls: string[] = [];
			const layer = DeleteDatabase.layer.pipe(
				Layer.provide(
					Layer.mergeAll(
						Layer.succeed(DbApi, {
							deleteDatabase: (_w: string, id: string) =>
								Effect.sync(() => void calls.push(`db:${id}`)),
						} as never),
						Layer.succeed(NotaraApi, {
							deleteBlock: (id: string) =>
								Effect.sync(() => void calls.push(`block:${id}`)),
						} as never),
					),
				),
			);
			const handler = yield* DeleteDatabase.pipe(Effect.provide(layer));
			// The handler's FrameworkService requirement is type-level only.
			const run = (a: Parameters<typeof handler>[0]) =>
				handler(a) as Effect.Effect<typeof BlockEditorMessage.Type>;
			const args = {
				workspaceId: "w1",
				databaseId: "d1",
				name: "Tasks",
				blockId: "b2",
			};
			const asked: string[] = [];
			const answer = (yes: boolean) => {
				globalThis.confirm = (m?: string) => {
					asked.push(m ?? "");
					return yes;
				};
			};
			answer(false);
			yield* run(args);
			assert.deepStrictEqual(calls, []);
			answer(true);
			const done = yield* run(args);
			assert.deepStrictEqual(calls, ["db:d1", "block:b2"]);
			assert.deepStrictEqual(
				done,
				BlockEditorMessage.DeletedDatabase({ blockId: "b2" }),
			);
			assert.strictEqual(
				asked[0],
				'Delete database "Tasks"? It can be restored from Trash.',
			);
		}),
	);
});

describe("BlockEditor: right-click", () => {
	const pointer = {
		button: 2,
		x: 300,
		y: 200,
		shift: false,
		ctrl: false,
		alt: false,
		meta: false,
		pointerId: -1,
		pointerType: "mouse",
	};

	it.effect(
		"opens the block menu at the pointer, a floating panel kept in the viewport",
		() =>
			Effect.gen(function* () {
				(yield* workspaceScene(
					BlockEditorNoDeps,
					props([block("b1", "divider", "", 0)]),
				))
					.fire(Locator.attr("data-block-id", "b1"), "contextmenu", pointer)
					.expect(HtmlLocator.role("menu"))
					.toHaveStyle({ position: "fixed", left: "300px", top: "200px" })
					.expect(HtmlLocator.role("menu"))
					.toHaveAttribute("data-fit", "")
					.expect(HtmlLocator.role("menuitem"))
					.toHaveCount(4);
			}),
	);

	it.effect("a database ignores it away from its name", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BlockEditorNoDeps, {
				...props([block("b2", "database", "d1", 0)]),
				databases: [{ id: "d1", name: "Tasks" }],
			}))
				.fire(Locator.attr("data-block-id", "b2"), "contextmenu", pointer)
				.expectIgnored()
				.expect(HtmlLocator.role("menu"))
				.toHaveCount(0);
		}),
	);
});
