import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AuthApi } from "./AuthApi.ts";
import { authCard, authField } from "./authChrome.ts";
import { AppRoute } from "./routes.ts";
import * as kit from "./ui/index.ts";

export const ForgotPasswordMessage = UiSchema.TaggedEnum({
	ChangedEmail: { value: Schema.String },
	SubmittedForm: {},
	SucceededRequest: {},
	FailedRequest: { error: Schema.String },
});

export class RequestPasswordReset extends Command.Service<RequestPasswordReset>()(
	"notara/RequestPasswordReset",
	{ args: { email: Schema.String }, success: ForgotPasswordMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return ({ email }) =>
				auth.requestPasswordReset(email).pipe(
					Effect.match({
						onSuccess: () => ForgotPasswordMessage.SucceededRequest(),
						onFailure: (e) =>
							ForgotPasswordMessage.FailedRequest({ error: e.message }),
					}),
				);
		}),
	);
}

export const ForgotPasswordPageNoDeps = Html.component({
	name: "ForgotPasswordPage",
	model: Schema.Struct({
		email: Schema.String,
		status: Schema.Literals(["idle", "sending", "sent"]),
		error: Schema.NullOr(Schema.String),
	}),
	message: ForgotPasswordMessage,
	restore: false,
}).make({
	init: () => ({ email: "", status: "idle", error: null }),
	update: {
		ChangedEmail: ($, { value }) => $.evolve({ email: value }),
		SubmittedForm: ($) =>
			$.model.status !== "idle" || $.model.email === ""
				? $.model
				: $.evolve({ status: "sending", error: null }).run(
						RequestPasswordReset.make({ email: $.model.email }),
					),
		SucceededRequest: ($) => $.evolve({ status: "sent" }),
		FailedRequest: ($, { error }) => $.evolve({ status: "idle", error }),
	},
	view: (h, model) =>
		authCard(
			h,
			h.div
				.class("auth-heading")
				.children(h.h1.children("Reset your password")),
			model.status === "sent"
				? h.div
						.class("auth-success-box")
						.attr("role", "status")
						.children(
							"Reset email sent. Check your inbox, and your spam folder.",
						)
				: h.form
						.attr("aria-label", "Request a reset link")
						.class("auth-form")
						.on("submit", ForgotPasswordMessage.SubmittedForm())
						.children(
							authField(
								h,
								"auth-email",
								"Email",
								kit
									.input(h)
									.attr("id", "auth-email")
									.attr("type", "email")
									.attr("placeholder", "you@example.com")
									.attr("required", "")
									.attr("autocomplete", "email")
									.value(model.email)
									.on("input", ({ value }) =>
										ForgotPasswordMessage.ChangedEmail({ value }),
									),
							),
							model.error !== null &&
								h.p
									.class("auth-error")
									.attr("role", "alert")
									.children(model.error),
							kit
								.button(h, { look: "authSubmit", submit: true })
								.attr("disabled", model.status === "sending" ? "" : undefined)
								.children(
									model.status === "sending" ? "Sending..." : "Send reset link",
								),
						),
			h.p
				.class("auth-footer")
				.children(
					h.a
						.class("auth-toggle")
						.attr("href", AppRoute.print(AppRoute.Login()))
						.children("Back to sign in"),
				),
		),
});

export const ForgotPasswordPage = ForgotPasswordPageNoDeps.pipe(
	Component.provide(RequestPasswordReset.layer),
);
