import { assert, describe, it } from "@effect/vitest";
import { Cause } from "effect";
import { AsyncResult } from "effect/reactivity";
import { failureLabel, reportFailure } from "./failure.ts";
import { NotaraApiError } from "./NotaraApi.ts";

const failed = (reason: string) =>
	AsyncResult.failure(Cause.fail(reason)) as AsyncResult.Failure<
		unknown,
		string
	>;

describe("failed loads name themselves", () => {
	it("logs the cause with the RPC tag and keeps a short reason", () => {
		const logged: unknown[][] = [];
		const original = console.error;
		console.error = (...args: unknown[]) => void logged.push(args);
		try {
			const cause = { _tag: "NotFoundError", message: "page missing" };
			const reason = reportFailure("listPages")(
				new NotaraApiError({ message: "page missing", cause }),
			);
			assert.strictEqual(reason, "listPages NotFoundError: page missing");
			assert.deepStrictEqual(logged, [
				["[notara] listPages failed", "page missing", cause],
			]);
		} finally {
			console.error = original;
		}
	});

	it("a defect without a typed cause is still named by its RPC", () => {
		const original = console.error;
		console.error = () => undefined;
		try {
			assert.strictEqual(
				reportFailure("listBlocks")(
					new NotaraApiError({ message: "Schema validation failed" }),
				),
				"listBlocks: Schema validation failed",
			);
		} finally {
			console.error = original;
		}
	});

	it("the alert label is one line, bounded, without a stack", () => {
		const long = `listPages: ${"x".repeat(500)}\n    at stack`;
		const label = failureLabel("Could not load pages", failed(long));
		assert.strictEqual(label.includes("\n"), false);
		assert.strictEqual(label.includes("at stack"), false);
		assert.isAtMost(label.length, "Could not load pages ()".length + 120);
		assert.strictEqual(
			failureLabel("Could not load pages", failed("listPages: boom")),
			"Could not load pages (listPages: boom)",
		);
	});
});
