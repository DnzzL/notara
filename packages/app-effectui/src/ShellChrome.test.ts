import { Router } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { PresenceAvatars } from "./PresenceAvatars.ts";
import { ChromeEvents, ShellChrome } from "./ShellChrome.ts";

const props = { searching: false };

describe("ShellChrome", () => {
	it.effect("offers the app's search trigger and the page filter", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ShellChrome, props);
			scene
				.expect(HtmlLocator.role("button", { name: /Search/ }))
				.toExist()
				.type(HtmlLocator.label("Filter visible pages"), "road")
				.emitted(ChromeEvents.FilteredPages({ value: "road" }));
		}),
	);

	it.effect("Ctrl+[ and Ctrl+] walk the history, as in the app", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ShellChrome, props);
			scene
				.fireDocument("keydown", { key: "[", ctrl: true })
				.resolve(Router.Back, "navigated")
				.fireDocument("keydown", { key: "]", ctrl: true })
				.resolve(Router.Forward, "navigated");
		}),
	);
});

describe("PresenceAvatars", () => {
	const people = (n: number) =>
		Array.from({ length: n }, (_, i) => ({
			userId: `u${i}`,
			name: `Ada Lovelace${i}`,
		}));

	it.effect("shows at most 4 avatars then a +N overflow", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(PresenceAvatars, {
				others: people(6),
			});
			scene
				.expect(Locator.text("+2"))
				.toExist()
				.expect(Locator.attr("aria-label", "6 other collaborators here"))
				.toExist();
		}),
	);

	it.effect("renders nothing when alone", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(PresenceAvatars, { others: [] });
			scene
				.expect(Locator.attr("aria-label", "0 other collaborators here"))
				.toBeAbsent();
		}),
	);
});
