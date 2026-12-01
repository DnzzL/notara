import { Component, Router } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	ForgotPasswordMessage,
	ForgotPasswordPageNoDeps,
	RequestPasswordReset,
} from "./ForgotPasswordPage.ts";
import { JoinByToken, JoinMessage, JoinPageNoDeps } from "./JoinPage.ts";
import {
	ResetPassword,
	ResetPasswordMessage,
	ResetPasswordPageNoDeps,
	ReturnToLogin,
} from "./ResetPasswordPage.ts";
import { AppRoute } from "./routes.ts";

describe("ForgotPasswordPage", () => {
	const form = HtmlLocator.role("form", { name: "Request a reset link" });

	it.effect("asks for a reset link, then confirms", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ForgotPasswordPageNoDeps, {});
			scene
				.type(HtmlLocator.label("Email"), "ada@example.com")
				.submit(form)
				.expectExact(RequestPasswordReset.make({ email: "ada@example.com" }))
				.resolve(RequestPasswordReset, ForgotPasswordMessage.SucceededRequest())
				.expect(
					Locator.text(
						"Reset email sent. Check your inbox, and your spam folder.",
					),
				)
				.toExist();
		}),
	);

	it.effect(
		"a refused request shows the server's message and can be retried",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ForgotPasswordPageNoDeps, {});
				scene
					.type(HtmlLocator.label("Email"), "ada@example.com")
					.submit(form)
					.resolve(
						RequestPasswordReset,
						ForgotPasswordMessage.FailedRequest({ error: "Too many requests" }),
					)
					.expect(Locator.text("Too many requests"))
					.toExist()
					.expect(HtmlLocator.role("button", { name: "Send reset link" }))
					.toBeDisabled(false);
			}),
	);
});

describe("ResetPasswordPage", () => {
	const form = HtmlLocator.role("form", { name: "Choose a new password" });
	const password = HtmlLocator.label("New password");
	const confirm = HtmlLocator.label("Confirm password");

	it.effect("a link without a token is reported, not offered a form", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ResetPasswordPageNoDeps, {});
			scene
				.expect(HtmlLocator.role("heading", { name: "Invalid link" }))
				.toExist()
				.expect(form)
				.toBeAbsent();
		}),
	);

	it.effect("mismatched or short passwords never reach the server", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ResetPasswordPageNoDeps, {
				token: "t0k",
			});
			scene
				.type(password, "longenough")
				.type(confirm, "different!")
				.submit(form)
				.expectNone()
				.expect(Locator.text("Passwords don't match"))
				.toExist()
				.type(password, "short")
				.type(confirm, "short")
				.submit(form)
				.expectNone()
				.expect(Locator.text("Your password must be at least 8 characters."))
				.toExist();
		}),
	);

	it.effect(
		"a valid reset is sent with the token, then returns to sign in",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ResetPasswordPageNoDeps, {
					token: "t0k",
				});
				scene
					.type(password, "longenough")
					.type(confirm, "longenough")
					.submit(form)
					.expectExact(
						ResetPassword.make({ token: "t0k", password: "longenough" }),
					)
					.resolve(ResetPassword, ResetPasswordMessage.SucceededReset())
					.expectExact(ReturnToLogin.make())
					.resolve(ReturnToLogin, Component.noop)
					.expect(Locator.text("Password updated! Redirecting to sign in…"))
					.toExist();
			}),
	);
});

describe("JoinPage", () => {
	it.effect("joins on mount, then moves to the workspace", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(JoinPageNoDeps, { token: "inv1" });
			scene
				.expectExact(JoinByToken.make({ token: "inv1" }))
				.resolve(JoinByToken, JoinMessage.SucceededJoin({ slug: "acme" }))
				.expectExact(
					Router.replace(
						AppRoute,
						AppRoute.Workspace({ params: { slug: "acme" } }),
					),
				)
				.resolve(Router.Replace, "navigated");
		}),
	);

	it.effect("a bad token ends on an explanation with a way out", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(JoinPageNoDeps, { token: "nope" });
			scene
				.resolve(JoinByToken, JoinMessage.FailedJoin())
				.expect(HtmlLocator.role("heading", { name: "Invalid invite link" }))
				.toExist()
				.expect(HtmlLocator.role("link", { name: "Go to your workspaces" }))
				.toExist();
		}),
	);
});
