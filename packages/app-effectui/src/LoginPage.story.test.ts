import { Story } from "@effect/ui/testing";
import { assert, it } from "@effect/vitest";
import { Effect } from "effect";
import { LoginMessage, LoginPageNoDeps, SignIn } from "./LoginPage.ts";

it.effect(
	"a refused sign in unlocks the form and keeps the error in the Model",
	() =>
		Effect.gen(function* () {
			const story = yield* Story.make(LoginPageNoDeps, {});
			story
				.given({
					mode: "login",
					name: "",
					unverifiedEmail: null,
					resent: false,
					email: "spike@example.com",
					password: "wrong",
					submitting: false,
					error: null,
				})
				.send(LoginMessage.SubmittedForm())
				.expectExact(
					SignIn.make({ email: "spike@example.com", password: "wrong" }),
				)
				.resolve(
					SignIn,
					LoginMessage.FailedSignIn({
						error: "Invalid email or password",
						unverified: false,
					}),
				);
			assert.strictEqual(story.model.submitting, false);
			assert.strictEqual(story.model.error, "Invalid email or password");
		}),
);
