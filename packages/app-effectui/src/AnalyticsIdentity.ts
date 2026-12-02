import { Effect, Layer, Schema } from "effect";
import { Command } from "effect/ui";
import { identify, resetAnalytics } from "./analytics.ts";

// Ties PostHog's distinct_id to the signed-in user (the user id, never the
// email: only its domain travels). Both are no-ops until PostHog has been
// started, which only happens after Accept. The App runs them when its session
// changes.
export class IdentifyUser extends Command.Service<IdentifyUser>()(
	"notara/IdentifyUser",
	{
		args: { userId: Schema.String, emailDomain: Schema.NullOr(Schema.String) },
	},
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ userId, emailDomain }) =>
			Effect.sync(() =>
				identify(
					userId,
					emailDomain === null ? {} : { email_domain: emailDomain },
				),
			),
		),
	);
}

/** Sign-out: the next anonymous session must not join the previous user's. */
export class ForgetUser extends Command.Service<ForgetUser>()(
	"notara/ForgetUser",
	{},
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() => Effect.sync(resetAnalytics)),
	);
}

export const AnalyticsIdentityLayer = Layer.mergeAll(
	IdentifyUser.layer,
	ForgetUser.layer,
);
