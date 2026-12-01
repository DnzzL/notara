import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import {
	PurgeItem,
	RestoreItem,
	TrashEvents,
	TrashMessage,
	TrashModalNoDeps,
} from "./TrashModal.ts";

const props = { workspaceId: "w1" };
const item = (kind: "page" | "database", id: string, label: string) => ({
	kind,
	id,
	label,
	deletedAt: null,
});

describe("TrashModal (Scene)", () => {
	it.effect("lists trashed items with their kind", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(TrashModalNoDeps, props);
			scene
				.loaded("trash", [
					item("page", "p1", "Old plan"),
					item("database", "d1", "Tasks"),
				])
				.expect(Locator.text("Old plan"))
				.toExist()
				.expect(Locator.text("Tasks"))
				.toExist();
		}),
	);

	it.effect("an empty trash says so", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(TrashModalNoDeps, props);
			scene
				.loaded("trash", [])
				.expect(Locator.text("Trash is empty"))
				.toExist();
		}),
	);

	it.effect(
		"Escape and a click on the scrim close it, like the app's Modal",
		() =>
			Effect.gen(function* () {
				(yield* HtmlScene.make(TrashModalNoDeps, props))
					.loaded("trash", [])
					.fire(HtmlLocator.role("dialog", { name: "Trash" }), "cancel", {
						cancelable: true,
					})
					.emitted(TrashEvents.Closed());
				(yield* HtmlScene.make(TrashModalNoDeps, props))
					.loaded("trash", [])
					.click(Locator.attr("data-part", "scrim"))
					.emitted(TrashEvents.Closed());
			}),
	);

	it.effect("a load failure is announced", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(TrashModalNoDeps, props);
			scene
				.loadFailed("trash", "boom")
				.expect(HtmlLocator.role("alert"))
				.toHaveText("Couldn't load trash");
		}),
	);
});

describe("TrashModal (Story)", () => {
	it.effect("restore runs the command and locks the row until it answers", () =>
		Effect.gen(function* () {
			const story = (yield* Story.make(TrashModalNoDeps, props)).keepPending(
				"trash",
			);
			story
				.send(TrashMessage.ClickedRestore({ kind: "page", id: "p1" }))
				.expectExact(
					RestoreItem.make({ workspaceId: "w1", kind: "page", id: "p1" }),
				);
			assert.deepStrictEqual(story.model.busy, ["p1"]);
			story.resolve(RestoreItem, TrashMessage.SucceededOp({ id: "p1" }));
			assert.deepStrictEqual(story.model.busy, []);
		}),
	);

	it.effect("purge needs a confirmation before it runs anything", () =>
		Effect.gen(function* () {
			const story = (yield* Story.make(TrashModalNoDeps, props)).keepPending(
				"trash",
			);
			story
				.send(TrashMessage.ClickedPurge({ kind: "page", id: "p1" }))
				.expectNone();
			assert.deepStrictEqual(story.model.confirming, {
				kind: "page",
				id: "p1",
			});
			story
				.send(TrashMessage.ConfirmedPurge())
				.expectExact(
					PurgeItem.make({ workspaceId: "w1", kind: "page", id: "p1" }),
				);
			assert.strictEqual(story.model.confirming, null);
			story.resolve(PurgeItem, TrashMessage.SucceededOp({ id: "p1" }));
		}),
	);

	it.effect("cancelling a purge runs nothing", () =>
		Effect.gen(function* () {
			const story = (yield* Story.make(TrashModalNoDeps, props)).keepPending(
				"trash",
			);
			story
				.send(TrashMessage.ClickedPurge({ kind: "page", id: "p1" }))
				.send(TrashMessage.CancelledPurge())
				.expectNone();
			assert.strictEqual(story.model.confirming, null);
		}),
	);

	it.effect("a failed op unlocks the row and raises an error toast", () =>
		Effect.gen(function* () {
			const story = (yield* Story.make(TrashModalNoDeps, props)).keepPending(
				"trash",
			);
			story
				.shared(ToastProvider, { toasts: [] })
				.send(
					TrashMessage.FailedOp({ op: "restore", id: "p1", reason: "nope" }),
				)
				.sent(
					ToastProvider,
					ToastMessage.Pushed({
						title: "Couldn't restore: nope",
						kind: "error",
					}),
				);
			assert.deepStrictEqual(story.model.busy, []);
		}),
	);

	it.effect("ops on two rows run side by side", () =>
		Effect.gen(function* () {
			const story = (yield* Story.make(TrashModalNoDeps, props)).keepPending(
				"trash",
			);
			story
				.send(TrashMessage.ClickedRestore({ kind: "page", id: "p1" }))
				.expectExact(
					RestoreItem.make({ workspaceId: "w1", kind: "page", id: "p1" }),
				)
				.keepPending(RestoreItem)
				.send(TrashMessage.ClickedRestore({ kind: "page", id: "p2" }))
				.expectHas(
					RestoreItem.make({ workspaceId: "w1", kind: "page", id: "p2" }),
				);
			assert.deepStrictEqual(story.model.busy, ["p1", "p2"]);
			story.resolve(RestoreItem, TrashMessage.SucceededOp({ id: "p1" }));
			assert.deepStrictEqual(story.model.busy, ["p2"]);
			story.resolve(RestoreItem, TrashMessage.SucceededOp({ id: "p2" }));
		}),
	);
});
