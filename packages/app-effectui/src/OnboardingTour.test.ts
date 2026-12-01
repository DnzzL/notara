import { Component } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	MeasureTarget,
	OnboardingTourNoDeps,
	RecordTour,
	STEPS,
	TourEvents,
	TourMessage,
} from "./OnboardingTour.ts";

const started = () =>
	Story.make(OnboardingTourNoDeps, {}).pipe(
		Effect.map((s) =>
			s
				.expectExact(RecordTour.make({ outcome: "started" }))
				.resolve(RecordTour, Component.noop),
		),
	);

describe("OnboardingTour", () => {
	it.effect("opens on the welcome dialog, step 1 of 6", () =>
		Effect.gen(function* () {
			(yield* HtmlScene.make(OnboardingTourNoDeps, {}))
				.resolve(RecordTour, Component.noop)
				.expect(HtmlLocator.role("dialog", { name: "Welcome to Notara 👋" }))
				.toExist()
				.expect(Locator.text("1 of 6"))
				.toExist();
		}),
	);

	it.effect("Next measures the next step's target and points at it", () =>
		Effect.gen(function* () {
			const s = (yield* started())
				.send(TourMessage.ClickedAction({ action: "next" }))
				.expectExact(
					MeasureTarget.make({ step: 1, selector: "[data-sidebar]" }),
				)
				.resolve(
					MeasureTarget,
					TourMessage.MeasuredTarget({
						step: 1,
						rect: { top: 0, left: 0, width: 260, height: 900 },
					}),
				);
			assert.strictEqual(s.model.step, 1);
			assert.deepStrictEqual(s.model.target, {
				top: 0,
				left: 0,
				width: 260,
				height: 900,
			});
		}),
	);

	it.effect("Skip ends the tour as skipped", () =>
		Effect.gen(function* () {
			(yield* started())
				.send(TourMessage.ClickedAction({ action: "dismiss" }))
				.emitted(TourEvents.Ended())
				.expectExact(RecordTour.make({ outcome: "skipped" }))
				.resolve(RecordTour, Component.noop);
		}),
	);

	it.effect("the last step ends the tour as completed", () =>
		Effect.gen(function* () {
			const s = yield* started();
			for (let step = 1; step < STEPS.length; step++) {
				s.send(TourMessage.ClickedAction({ action: "next" }));
				const target = STEPS[step]?.target;
				if (target !== undefined)
					s.resolve(
						MeasureTarget,
						TourMessage.MeasuredTarget({ step, rect: null }),
					);
			}
			s.send(TourMessage.ClickedAction({ action: "dismiss" }))
				.emitted(TourEvents.Ended())
				.expectExact(RecordTour.make({ outcome: "completed" }))
				.resolve(RecordTour, Component.noop);
		}),
	);
});
