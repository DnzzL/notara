import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AuthApi } from "./AuthApi.ts";
import { authCard, authField } from "./authChrome.ts";
import { AppRoute } from "./routes.ts";
import * as kit from "./ui/index.ts";

export const MIN_PASSWORD = 8;

export const ResetPasswordMessage = UiSchema.TaggedEnum({
	ChangedPassword: { value: Schema.String },
	ChangedConfirm: { value: Schema.String },
	SubmittedForm: {},
	SucceededReset: {},
	FailedReset: { error: Schema.String },
});

export class ResetPassword extends Command.Service<ResetPassword>()(
	"notara/ResetPassword",
	{
		args: { token: Schema.String, password: Schema.String },
		success: ResetPasswordMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return ({ token, password }) =>
				auth.resetPassword(token, password).pipe(
					Effect.match({
						onSuccess: () => ResetPasswordMessage.SucceededReset(),
						onFailure: (e) =>
							ResetPasswordMessage.FailedReset({ error: e.message }),
					}),
				);
		}),
	);
}

// Silent Command: after the confirmation has been readable for 2s, go sign in.
export class ReturnToLogin extends Command.Service<ReturnToLogin>()(
	"notara/ReturnToLogin",
	{},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const router = yield* Router.Router;
			return () =>
				Effect.sleep("2 seconds").pipe(
					Effect.andThen(router.push(AppRoute.Login())),
				);
		}),
	);
}

export const ResetPasswordPageNoDeps = Html.component({
	name: "ResetPasswordPage",
	props: Schema.Struct({ token: Schema.optional(Schema.String) }),
	model: Schema.Struct({
		password: Schema.String,
		confirm: Schema.String,
		submitting: Schema.Boolean,
		done: Schema.Boolean,
		error: Schema.NullOr(Schema.String),
	}),
	message: ResetPasswordMessage,
	restore: false,
}).make({
	init: () => ({
		password: "",
		confirm: "",
		submitting: false,
		done: false,
		error: null,
	}),
	update: {
		ChangedPassword: ($, { value }) => $.evolve({ password: value }),
		ChangedConfirm: ($, { value }) => $.evolve({ confirm: value }),
		SubmittedForm: ($) => {
			const { password, confirm, submitting } = $.model;
			const token = $.props.token;
			if (submitting || token === undefined || token === "") return $.model;
			if (password !== confirm)
				return $.evolve({ error: "Passwords don't match" });
			if (password.length < MIN_PASSWORD)
				return $.evolve({
					error: `Your password must be at least ${MIN_PASSWORD} characters.`,
				});
			return $.evolve({ submitting: true, error: null }).run(
				ResetPassword.make({ token, password }),
			);
		},
		SucceededReset: ($) =>
			$.evolve({ submitting: false, done: true }).run(ReturnToLogin.make()),
		FailedReset: ($, { error }) => $.evolve({ submitting: false, error }),
	},
	view: (h, model) => {
		const token = h.props.token;
		if (token === undefined || token === "")
			return authCard(
				h,
				h.div
					.class("auth-heading")
					.children(
						h.h1.children("Invalid link"),
						h.p
							.class("auth-subheading")
							.children(
								"This reset link is missing a token. Please request a new one.",
							),
					),
				h.p
					.class("auth-footer")
					.children(
						h.a
							.class("auth-toggle")
							.attr("href", AppRoute.print(AppRoute.ForgotPassword()))
							.children("Request a new link"),
					),
			);
		return authCard(
			h,
			h.div.class("auth-heading").children(h.h1.children("New password")),
			model.done
				? h.div
						.class("auth-success-box")
						.attr("role", "status")
						.children("Password updated! Redirecting to sign in…")
				: h.form
						.attr("aria-label", "Choose a new password")
						.class("auth-form")
						.on("submit", ResetPasswordMessage.SubmittedForm())
						.children(
							authField(
								h,
								"auth-password",
								"New password",
								kit
									.input(h)
									.attr("id", "auth-password")
									.attr("type", "password")
									.attr("placeholder", "At least 8 characters")
									.attr("required", "")
									.attr("autocomplete", "new-password")
									.value(model.password)
									.on("input", ({ value }) =>
										ResetPasswordMessage.ChangedPassword({ value }),
									),
							),
							authField(
								h,
								"auth-confirm",
								"Confirm password",
								kit
									.input(h)
									.attr("id", "auth-confirm")
									.attr("type", "password")
									.attr("placeholder", "Repeat your password")
									.attr("required", "")
									.attr("autocomplete", "new-password")
									.value(model.confirm)
									.on("input", ({ value }) =>
										ResetPasswordMessage.ChangedConfirm({ value }),
									),
							),
							model.error !== null &&
								h.p
									.class("auth-error")
									.attr("role", "alert")
									.children(model.error),
							kit
								.button(h, { look: "authSubmit", submit: true })
								.attr("disabled", model.submitting ? "" : undefined)
								.children(model.submitting ? "Updating..." : "Update password"),
						),
		);
	},
});

export const ResetPasswordPage = ResetPasswordPageNoDeps.pipe(
	Component.provide([ResetPassword.layer, ReturnToLogin.layer]),
);
