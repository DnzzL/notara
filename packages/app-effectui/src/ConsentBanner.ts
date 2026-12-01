import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { enableAnalyticsIfConsented, getConsent, setConsent } from "#consent";

// The opt-in rule itself (nothing analytical before an explicit Accept) stays
// in packages/app's consent.ts, reached through "#consent". This component only
// asks for the choice.
const Decision = Schema.Literals(["accepted", "rejected"]);

export const ConsentMessage = UiSchema.TaggedEnum({
	LoadedConsent: { decision: Schema.NullOr(Decision) },
	ChoseConsent: { decision: Decision },
});

export class ReadConsent extends Command.Service<ReadConsent>()(
	"notara/ReadConsent",
	{ success: ConsentMessage },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			Effect.sync(() =>
				ConsentMessage.LoadedConsent({ decision: getConsent() }),
			),
		),
	);
}

/** Records the choice; PostHog starts only if it was Accept. */
export class StoreConsent extends Command.Service<StoreConsent>()(
	"notara/StoreConsent",
	{ args: { decision: Decision } },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ decision }) =>
			Effect.sync(() => {
				setConsent(decision);
				enableAnalyticsIfConsented();
			}),
		),
	);
}

/** Consent granted in an earlier session: start PostHog now. */
export class EnableAnalytics extends Command.Service<EnableAnalytics>()(
	"notara/EnableAnalytics",
	{},
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() => Effect.sync(enableAnalyticsIfConsented)),
	);
}

/**
 * Bottom-anchored, not modal. Reject has the same weight as Accept: opt-in must
 * be a free, equal choice.
 */
export const ConsentBannerNoDeps = Html.component({
	name: "ConsentBanner",
	model: Schema.Struct({
		loaded: Schema.Boolean,
		decision: Schema.NullOr(Decision),
	}),
	message: ConsentMessage,
	restore: false,
}).make({
	init: ($) => $.set({ loaded: false, decision: null }).run(ReadConsent.make()),
	update: {
		LoadedConsent: ($, { decision }) =>
			decision === "accepted"
				? $.evolve({ loaded: true, decision }).run(EnableAnalytics.make())
				: $.evolve({ loaded: true, decision }),
		ChoseConsent: ($, { decision }) =>
			$.evolve({ decision }).run(StoreConsent.make({ decision })),
	},
	view: (h, model) =>
		model.loaded && model.decision === null
			? h.div
					.attr("role", "dialog")
					.attr("aria-label", "Cookie consent")
					.attr("aria-describedby", "consent-banner-body")
					.class("consent-banner")
					.children(
						h.div.class("consent-banner-inner").children(
							h.div
								.id("consent-banner-body")
								.class("consent-banner-text")
								.children(
									h.strong.children("Cookies, briefly:"),
									" we use a single privacy-friendly analytics tool (PostHog, hosted in the EU) to learn what works on this page. Everything you do here stays optional. Read the details in our ",
									h.a.attr("href", "/privacy").children("privacy policy"),
									".",
								),
							h.div.class("consent-banner-actions").children(
								h.button
									.attr("type", "button")
									.class("consent-btn consent-btn-secondary")
									.attr("aria-label", "Reject analytics cookies")
									.on(
										"click",
										ConsentMessage.ChoseConsent({ decision: "rejected" }),
									)
									.children("Reject"),
								h.button
									.attr("type", "button")
									.class("consent-btn consent-btn-primary")
									.attr("aria-label", "Accept analytics cookies")
									.on(
										"click",
										ConsentMessage.ChoseConsent({ decision: "accepted" }),
									)
									.children("Accept"),
							),
						),
					)
			: h.span.attr("hidden", ""),
});

export const ConsentBanner = ConsentBannerNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			ReadConsent.layer,
			StoreConsent.layer,
			EnableAnalytics.layer,
		),
	),
);
