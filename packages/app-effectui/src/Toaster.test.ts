import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	dismissToast,
	pushToast,
	Toaster,
	ToastMessage,
	ToastProvider,
} from "./Toaster.ts";

describe("toast state", () => {
	it("keeps pushed toasts in order with fresh ids; dismiss removes one", () => {
		const s0 = { next: 1, toasts: [] };
		const s1 = pushToast(pushToast(s0, "a", "info"), "b", "error");
		assert.deepStrictEqual(dismissToast(s1, 1).toasts, [
			{ id: 2, title: "b", kind: "error" },
		]);
	});
});

describe("Toaster", () => {
	it.effect("an error toast is an alert; dismissing asks the provider", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Toaster, {});
			scene
				.shared(ToastProvider, {
					toasts: [{ id: 7, title: "Couldn't restore", kind: "error" }],
				})
				.expect(HtmlLocator.role("alert"))
				.toHaveText("Couldn't restore")
				.click(HtmlLocator.role("button", { name: "Dismiss" }))
				.sent(ToastProvider, ToastMessage.Dismissed({ id: 7 }));
		}),
	);

	it.effect("no toasts, no alerts", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Toaster, {});
			scene.expect(Locator.text("Couldn't")).toBeAbsent();
		}),
	);
});
