import {
	ApiCause,
	createTypedApiClient,
	type TypedApiClient,
} from "@notara/shared";
import { Cause, Option, Schema } from "effect";
import { setCurrentWorkspaceId } from "./rpc-client.ts";

// The one door to the server. Request/response types are inferred from the RPC
// schemas of @notara/shared: renaming a field there breaks the compile here.
// Same wire as the old front's client (same envelope, same headers).

const decodeCause = Schema.decodeUnknownOption(ApiCause);

/** A 403, kept as its own type as the old front's client does. */
class AccessDeniedError extends Error {
	readonly _tag = "AccessDeniedError";
	constructor(message: string) {
		super(message);
		this.name = "AccessDeniedError";
	}
}

/** The typed failure a handler declared, rebuilt from the serialized cause. */
const typedFailure = (cause: unknown): Option.Option<Error> =>
	decodeCause(cause).pipe(
		Option.flatMap(Cause.findErrorOption),
		Option.map((error) =>
			error._tag === "AuthError" && error.status === 403
				? new AccessDeniedError(error.message)
				: error,
		),
	);

const defectMessage = (defect: unknown): string => {
	if (typeof defect === "string") return defect;
	if (defect && typeof defect === "object") {
		const d = defect as Record<string, unknown>;
		return typeof d.message === "string" ? d.message : JSON.stringify(defect);
	}
	return "Unknown server error";
};

let nextId = 1;

/**
 * The workspace of the last `rpc(id)`. Block writes name no workspace (the
 * editor does not carry one) and ride on it, as they did on the old front's
 * global: the one ambient value left, kept so the wire stays identical.
 */
let lastWorkspaceId: string | null = null;

const transport =
	(workspaceId: string | null) =>
	async (
		method: string,
		payload: Record<string, unknown> | null,
	): Promise<unknown> => {
		const id = String(nextId++);
		const response = await fetch("/api", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(workspaceId ? { "X-Workspace-Id": workspaceId } : {}),
			},
			body: JSON.stringify({
				_tag: "Request",
				id,
				tag: method,
				payload,
				// The RPC envelope's headers, not HTTP ones: required even when empty.
				headers: [],
			}),
		});
		if (!response.ok)
			throw new Error(
				`RPC ${method} failed: ${response.status} ${response.statusText}`,
			);

		const results = (await response.json()) as Array<{
			requestId?: string;
			_tag: string;
			exit?: { _tag: string; value?: unknown; cause?: unknown };
			defect?: unknown;
		}>;
		const exit = results.find(
			(r) => r.requestId === id && r._tag === "Exit",
		)?.exit;
		if (exit) {
			if (exit._tag === "Failure")
				throw Option.getOrElse(
					typedFailure(exit.cause),
					() => new Error(`RPC ${method} error: ${JSON.stringify(exit.cause)}`),
				);
			return exit.value;
		}
		// Anything a handler fails with outside ApiError is a defect, sent
		// without a requestId.
		const defect = results.find((r) => r._tag === "Defect")?.defect;
		if (defect !== undefined) throw new Error(defectMessage(defect));
		throw new Error(`RPC ${method}: no response for id ${id}`);
	};

/**
 * The typed client for a workspace. The id travels as X-Workspace-Id on each
 * request of this client; without one it is the last workspace given.
 *
 * It is also mirrored into the old front's own global: the editor and the
 * uploader reused from there read it and cannot be given the id otherwise.
 */
export const rpc = (workspaceId?: string): TypedApiClient => {
	if (workspaceId !== undefined) {
		lastWorkspaceId = workspaceId;
		setCurrentWorkspaceId(workspaceId);
	}
	return createTypedApiClient(transport(lastWorkspaceId));
};

/** A REST call that failed, carrying whatever the server managed to say. */
export class RestError extends Error {
	readonly _tag = "RestError";
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
		this.name = "RestError";
	}
}

/** Never throws: an error handler that fails is worse than the error. */
const failureMessage = async (response: Response): Promise<string> => {
	const fallback = response.statusText
		? `${response.status} ${response.statusText}`
		: `Request failed with status ${response.status}`;
	try {
		const text = await response.text();
		if (!text) return fallback;
		const shorten = (body: string) =>
			`${fallback}: ${body.length > 300 ? `${body.slice(0, 300)}…` : body}`;
		try {
			const parsed = JSON.parse(text);
			const stated = parsed?.error || parsed?.message;
			return typeof stated === "string" && stated ? stated : shorten(text);
		} catch {
			return shorten(text);
		}
	} catch {
		return fallback;
	}
};

/**
 * A REST endpoint's parsed body (null for an empty one). A string body gets a
 * JSON content type unless the caller set one.
 */
export const restCall = async <T = unknown>(
	path: string,
	init: RequestInit = {},
	workspaceId: string | null = lastWorkspaceId,
): Promise<T> => {
	const headers: Record<string, string> = {
		...(init.headers as Record<string, string> | undefined),
	};
	if (typeof init.body === "string" && !headers["Content-Type"])
		headers["Content-Type"] = "application/json";
	if (workspaceId && !headers["X-Workspace-Id"])
		headers["X-Workspace-Id"] = workspaceId;

	const response = await fetch(path, { ...init, headers });
	if (!response.ok)
		throw new RestError(response.status, await failureMessage(response));

	const text = await response.text();
	if (!text) return null as T;
	try {
		return JSON.parse(text) as T;
	} catch {
		return text as T;
	}
};
