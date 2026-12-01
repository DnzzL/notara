import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AuthApi } from "./AuthApi.ts";
import { authCard, authField } from "./authChrome.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { AppRoute } from "./routes.ts";

export const LoginMessage = UiSchema.TaggedEnum({
	ChangedName: { value: Schema.String },
	ChangedEmail: { value: Schema.String },
	ChangedPassword: { value: Schema.String },
	ToggledMode: {},
	SubmittedForm: {},
	SucceededSignIn: {},
	// `unverified`: the server refused because the email is not confirmed yet.
	FailedSignIn: { error: Schema.String, unverified: Schema.Boolean },
	ClickedGoogle: {},
	// The page is navigating to Google; nothing left to show.
	StartedGoogle: {},
	FailedGoogle: { error: Schema.String },
	ClickedResend: {},
	SucceededResend: {},
	FailedResend: { error: Schema.String },
});

export const LoginEvents = UiSchema.TaggedEnum({ SignedIn: {} });

const UNVERIFIED = "EMAIL_NOT_VERIFIED";

const GOOGLE_PATHS: ReadonlyArray<readonly [string, string]> = [
	[
		"M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z",
		"#4285F4",
	],
	[
		"M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z",
		"#34A853",
	],
	[
		"M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z",
		"#FBBC05",
	],
	[
		"M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z",
		"#EA4335",
	],
];

const googleIcon = <M>(h: Html.H<M>) =>
	h.svg
		.attrs({
			width: "18",
			height: "18",
			viewBox: "0 0 18 18",
			fill: "none",
			"aria-hidden": "true",
		})
		.children(...GOOGLE_PATHS.map(([d, fill]) => h.path.attrs({ d, fill })));

// Sign in and sign up end the same way: a session cookie, so one Command.
export class SignIn extends Command.Service<SignIn>()("notara/SignIn", {
	args: { email: Schema.String, password: Schema.String },
	success: LoginMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ email, password }) =>
				api.signIn(email, password).pipe(
					Effect.match({
						onSuccess: () => LoginMessage.SucceededSignIn(),
						onFailure: (e) =>
							LoginMessage.FailedSignIn({
								error: e.message,
								unverified: e.code === UNVERIFIED,
							}),
					}),
				);
		}),
	);
}

export class SignUp extends Command.Service<SignUp>()("notara/SignUp", {
	args: {
		name: Schema.String,
		email: Schema.String,
		password: Schema.String,
	},
	success: LoginMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return (input) =>
				auth.signUp(input).pipe(
					Effect.match({
						onSuccess: () => LoginMessage.SucceededSignIn(),
						onFailure: (e) =>
							LoginMessage.FailedSignIn({
								error: e.message,
								unverified: e.code === UNVERIFIED,
							}),
					}),
				);
		}),
	);
}

export class GoogleSignIn extends Command.Service<GoogleSignIn>()(
	"notara/GoogleSignIn",
	{ success: LoginMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return () =>
				auth.signInWithGoogle.pipe(
					Effect.match({
						onSuccess: () => LoginMessage.StartedGoogle(),
						onFailure: (e) => LoginMessage.FailedGoogle({ error: e.message }),
					}),
				);
		}),
	);
}

export class ResendVerification extends Command.Service<ResendVerification>()(
	"notara/ResendVerification",
	{ args: { email: Schema.String }, success: LoginMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return ({ email }) =>
				auth.resendVerification(email).pipe(
					Effect.match({
						onSuccess: () => LoginMessage.SucceededResend(),
						onFailure: (e) => LoginMessage.FailedResend({ error: e.message }),
					}),
				);
		}),
	);
}

export const LoginPageNoDeps = Html.component({
	name: "LoginPage",
	model: Schema.Struct({
		mode: Schema.Literals(["login", "register"]),
		name: Schema.String,
		email: Schema.String,
		password: Schema.String,
		submitting: Schema.Boolean,
		error: Schema.NullOr(Schema.String),
		// The address a confirmation link can be re-sent to, once the server
		// said it is unconfirmed.
		unverifiedEmail: Schema.NullOr(Schema.String),
		resent: Schema.Boolean,
	}),
	message: LoginMessage,
	events: LoginEvents,
	restore: false,
}).make({
	init: () => ({
		mode: "login",
		name: "",
		email: "",
		password: "",
		submitting: false,
		error: null,
		unverifiedEmail: null,
		resent: false,
	}),
	update: {
		ChangedName: ($, { value }) => $.evolve({ name: value }),
		ChangedEmail: ($, { value }) => $.evolve({ email: value }),
		ChangedPassword: ($, { value }) => $.evolve({ password: value }),
		ToggledMode: ($) =>
			$.evolve({
				mode: $.model.mode === "login" ? "register" : "login",
				error: null,
				unverifiedEmail: null,
				resent: false,
			}),
		SubmittedForm: ($) => {
			const { mode, name, email, password, submitting } = $.model;
			if (
				submitting ||
				email === "" ||
				password === "" ||
				(mode === "register" && name === "")
			)
				return $.model;
			return $.evolve({
				submitting: true,
				error: null,
				unverifiedEmail: null,
				resent: false,
			}).run(
				mode === "login"
					? SignIn.make({ email, password })
					: SignUp.make({ name, email, password }),
			);
		},
		SucceededSignIn: ($) => $.emit(LoginEvents.SignedIn()),
		FailedSignIn: ($, { error, unverified }) =>
			$.evolve({
				submitting: false,
				error,
				unverifiedEmail: unverified ? $.model.email : null,
			}),
		ClickedGoogle: ($) => $.run(GoogleSignIn.make()),
		StartedGoogle: ($) => $.model,
		FailedGoogle: ($, { error }) => $.evolve({ error }),
		ClickedResend: ($) =>
			$.model.unverifiedEmail === null
				? $.model
				: $.run(ResendVerification.make({ email: $.model.unverifiedEmail })),
		SucceededResend: ($) => $.evolve({ resent: true }),
		FailedResend: ($, { error }) => $.evolve({ error }),
	},
	view: (h, model) => {
		const login = model.mode === "login";
		const title = login ? "Sign in" : "Create an account";
		const input = (id: string, type: string) =>
			h.input.attr("id", id).attr("type", type).attr("required", "");
		return authCard(
			h,
			h.div
				.class("auth-heading")
				.children(
					h.h1.children(login ? "Welcome back" : title),
					h.p
						.class("auth-subheading")
						.children(
							login
								? "Sign in to your workspace"
								: "Start writing. Everything stays organized.",
						),
				),
			h.button
				.class("oauth-btn")
				.attr("type", "button")
				.on("click", LoginMessage.ClickedGoogle())
				.children(googleIcon(h), "Continue with Google"),
			h.div
				.class("auth-divider")
				.children(h.span.children("or continue with email")),
			h.form
				.attr("aria-label", title)
				.class("auth-form")
				.on("submit", LoginMessage.SubmittedForm())
				.children(
					!login &&
						authField(
							h,
							"auth-name",
							"Full name",
							input("auth-name", "text")
								.attr("placeholder", "Ada Lovelace")
								.attr("autocomplete", "name")
								.value(model.name)
								.on("input", ({ value }) =>
									LoginMessage.ChangedName({ value }),
								),
						),
					authField(
						h,
						"auth-email",
						"Email",
						input("auth-email", "email")
							.attr("placeholder", "you@example.com")
							.attr("autocomplete", "username")
							.value(model.email)
							.on("input", ({ value }) => LoginMessage.ChangedEmail({ value })),
					),
					authField(
						h,
						"auth-password",
						"Password",
						input("auth-password", "password")
							.attr(
								"placeholder",
								login ? "Your password" : "At least 8 characters",
							)
							.attr("autocomplete", login ? "current-password" : "new-password")
							.value(model.password)
							.on("input", ({ value }) =>
								LoginMessage.ChangedPassword({ value }),
							),
						login
							? h.a
									.class("auth-forgot-link")
									.attr("href", AppRoute.print(AppRoute.ForgotPassword()))
									.children("Forgot password?")
							: undefined,
					),
					model.error !== null &&
						h.p.class("auth-error").attr("role", "alert").children(model.error),
					h.button
						.class("auth-submit")
						.attr("type", "submit")
						.attr("disabled", model.submitting ? "" : undefined)
						.children(
							model.submitting
								? login
									? "Signing in..."
									: "Creating account..."
								: login
									? "Sign in"
									: "Create account",
						),
				),
			model.unverifiedEmail !== null &&
				h.p
					.class("auth-footer")
					.children(
						model.resent
							? `A new confirmation link is on its way to ${model.unverifiedEmail}.`
							: "Confirm your email first: we sent you a link. ",
						!model.resent &&
							h.button
								.class("auth-toggle")
								.attr("type", "button")
								.on("click", LoginMessage.ClickedResend())
								.children("Resend confirmation link"),
					),
			h.p.class("auth-footer").children(
				login ? "New here? " : "Already have an account? ",
				h.button
					.class("auth-toggle")
					.attr("type", "button")
					.on("click", LoginMessage.ToggledMode())
					.children(login ? "Create an account" : "Sign in"),
			),
		);
	},
});

export const LoginPage = LoginPageNoDeps.pipe(
	Component.provide([
		SignIn.layer,
		SignUp.layer,
		GoogleSignIn.layer,
		ResendVerification.layer,
	]),
);
