import { Cause } from "effect";
import type { AsyncResult } from "effect/reactivity";
import type { NotaraApiError } from "./NotaraApi.ts";

const SHORT = 120;

/**
 * The error channel of a Query that feeds a screen: logs the full cause to the
 * console (the RPC tag, the typed error or defect, the decode issue) and keeps
 * a short reason for the alert. Without it a failed load is just "Could not
 * load X" and the browser's network tab shows an HTTP 200.
 */
export const reportFailure =
	(rpc: string) =>
	(e: NotaraApiError): string => {
		console.error(`[notara] ${rpc} failed`, e.message, e.cause ?? e);
		const typed = (e.cause as { _tag?: unknown } | undefined)?._tag;
		const tag = typeof typed === "string" ? ` ${typed}` : "";
		return `${rpc}${tag}: ${e.message}`;
	};

/**
 * "Could not load X (listPages: reason)": one line, no stack, for an alert's
 * title and aria-label. The reason is whatever `reportFailure` kept.
 */
export const failureLabel = (
	what: string,
	failure: AsyncResult.Failure<unknown, string>,
): string => {
	const reason = String(Cause.squash(failure.cause))
		.split("\n")[0]
		?.slice(0, SHORT);
	return reason ? `${what} (${reason})` : what;
};
