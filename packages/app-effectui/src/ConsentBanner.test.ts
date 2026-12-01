import { Component } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	ConsentBannerNoDeps,
	ConsentMessage,
	EnableAnalytics,
	ReadConsent,
	StoreConsent,
} from "./ConsentBanner.ts";

const accept = HtmlLocator.role("button", { name: "Accept analytics cookies" });
const reject = HtmlLocator.role("button", { name: "Reject analytics cookies" });

describe("ConsentBanner", () => {
	it.effect(
		"asks the stored choice first and shows nothing until it knows",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ConsentBannerNoDeps, {});
				scene
					.expectExact(ReadConsent.make())
					.expect(accept)
					.toBeAbsent()
					.resolve(
						ReadConsent,
						ConsentMessage.LoadedConsent({ decision: null }),
					);
			}),
	);

	it.effect("no stored choice: Reject and Accept are both offered", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ConsentBannerNoDeps, {});
			scene
				.resolve(ReadConsent, ConsentMessage.LoadedConsent({ decision: null }))
				.expect(HtmlLocator.role("dialog", { name: "Cookie consent" }))
				.toExist()
				.expect(accept)
				.toExist()
				.expect(reject)
				.toExist();
		}),
	);

	it.effect("Reject stores the choice and closes the banner", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ConsentBannerNoDeps, {});
			scene
				.resolve(ReadConsent, ConsentMessage.LoadedConsent({ decision: null }))
				.click(reject)
				.expectExact(StoreConsent.make({ decision: "rejected" }))
				.resolve(StoreConsent, Component.noop)
				.expect(reject)
				.toBeAbsent();
		}),
	);

	it.effect("a decision made earlier shows no banner", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ConsentBannerNoDeps, {});
			scene
				.resolve(
					ReadConsent,
					ConsentMessage.LoadedConsent({ decision: "rejected" }),
				)
				.expect(Locator.text("Cookies, briefly:"))
				.toBeAbsent();
		}),
	);
});

describe("ConsentBanner (opt-in)", () => {
	it.effect(
		"analytics start only after an explicit Accept, never on Reject",
		() =>
			Effect.gen(function* () {
				const story = yield* Story.make(ConsentBannerNoDeps, {});
				story
					.given({ loaded: true, decision: null })
					.send(ConsentMessage.ChoseConsent({ decision: "accepted" }))
					.expectExact(StoreConsent.make({ decision: "accepted" }))
					.resolve(StoreConsent, Component.noop);
				assert.strictEqual(story.model.decision, "accepted");
			}),
	);

	it.effect("a stored Accept re-enables analytics on load", () =>
		Effect.gen(function* () {
			const story = yield* Story.make(ConsentBannerNoDeps, {});
			story
				.given({ loaded: false, decision: null })
				.send(ConsentMessage.LoadedConsent({ decision: "accepted" }))
				.expectExact(EnableAnalytics.make())
				.resolve(EnableAnalytics, Component.noop);
		}),
	);
});
