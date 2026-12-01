import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	LoginEvents,
	LoginMessage,
	LoginPageNoDeps,
	ResendVerification,
	SignIn,
	SignUp,
} from "./LoginPage.ts";

const form = HtmlLocator.role("form", { name: "Sign in" });
const email = HtmlLocator.label("Email");
const password = HtmlLocator.label("Password");

describe("LoginPage", () => {
	it.effect("an empty form does not call the server", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(LoginPageNoDeps, {});
			scene.submit(form).expectNone();
		}),
	);

	it.effect(
		"submits credentials, locks the button, emits SignedIn on success",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(LoginPageNoDeps, {});
				scene
					.type(email, "spike@example.com")
					.type(password, "secret")
					.submit(form)
					.expect(HtmlLocator.role("button", { name: "Signing in..." }))
					.toBeDisabled()
					.expectExact(
						SignIn.make({ email: "spike@example.com", password: "secret" }),
					)
					.resolve(SignIn, LoginMessage.SucceededSignIn())
					.emitted(LoginEvents.SignedIn());
			}),
	);

	it.effect(
		"a refused sign in shows the server's message and unlocks the form",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(LoginPageNoDeps, {});
				scene
					.type(email, "spike@example.com")
					.type(password, "wrong")
					.submit(form)
					.resolve(
						SignIn,
						LoginMessage.FailedSignIn({
							error: "Invalid email or password",
							unverified: false,
						}),
					)
					.expect(Locator.text("Invalid email or password"))
					.toExist()
					.expect(HtmlLocator.role("button", { name: "Sign in" }))
					.toBeDisabled(false);
			}),
	);
});

describe("LoginPage (register, unconfirmed email)", () => {
	const name = HtmlLocator.label("Full name");

	it.effect(
		"create-account mode asks for a name before it calls the server",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(LoginPageNoDeps, {});
				scene
					.click(HtmlLocator.role("button", { name: "Create an account" }))
					.type(email, "ada@example.com")
					.type(password, "correct horse")
					.submit(HtmlLocator.role("form", { name: "Create an account" }))
					.expectNone()
					.type(name, "Ada")
					.submit(HtmlLocator.role("form", { name: "Create an account" }))
					.expectExact(
						SignUp.make({
							name: "Ada",
							email: "ada@example.com",
							password: "correct horse",
						}),
					)
					.resolve(SignUp, LoginMessage.SucceededSignIn())
					.emitted(LoginEvents.SignedIn());
			}),
	);

	it.effect("an unconfirmed email offers to resend the link, once", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(LoginPageNoDeps, {});
			scene
				.type(email, "ada@example.com")
				.type(password, "secret")
				.submit(form)
				.resolve(
					SignIn,
					LoginMessage.FailedSignIn({
						error: "Email not verified",
						unverified: true,
					}),
				)
				.click(HtmlLocator.role("button", { name: "Resend confirmation link" }))
				.expectExact(ResendVerification.make({ email: "ada@example.com" }))
				.resolve(ResendVerification, LoginMessage.SucceededResend())
				.expect(
					Locator.text(
						"A new confirmation link is on its way to ada@example.com.",
					),
				)
				.toExist()
				.expect(
					HtmlLocator.role("button", { name: "Resend confirmation link" }),
				)
				.toBeAbsent();
		}),
	);
});
