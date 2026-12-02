import { Effect } from "effect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { WorkspaceDb } from "../db/db.js";
import { BASE_URL } from "../platform/email.js";
import { makeChangeStreamHandler } from "../realtime/change-events.js";
import { llmsTxt } from "./llms.js";
import { spec as openApiSpec, swaggerHtml } from "./openapi.js";
import { registerTypedOperations, typedOperations } from "./operations.js";
import { handle } from "./response.js";

// ── Route registration ────────────────────────────────────────────────────────

export const registerV1Routes = Effect.gen(function* () {
	const router = yield* HttpRouter.HttpRouter;

	// ── OpenAPI spec + Swagger UI ─────────────────────────────────────────────

	yield* router.add(
		"GET",
		"/api/v1/openapi.json",
		Effect.succeed(
			HttpServerResponse.text(JSON.stringify(openApiSpec, null, 2), {
				headers: { "Content-Type": "application/json" },
			}),
		),
	);

	yield* router.add(
		"GET",
		"/llms.txt",
		Effect.succeed(
			HttpServerResponse.text(llmsTxt(typedOperations, BASE_URL), {
				headers: { "Content-Type": "text/plain; charset=utf-8" },
			}),
		),
	);

	yield* router.add(
		"GET",
		"/api/docs",
		Effect.succeed(
			HttpServerResponse.text(swaggerHtml, {
				headers: { "Content-Type": "text/html" },
			}),
		),
	);

	// ── All resource routes: one operation table drives REST registration +
	// OpenAPI ─────────────────────────────────────────────────────────────────
	// See rest/operations.ts — every route below (workspaces, pages, blocks,
	// databases, fields, records, search, trash) is declared once there, each running its
	// permission check and its mutation inside a single workspace-layer
	// acquisition.

	yield* registerTypedOperations(router, typedOperations);

	// Change events (SSE). Not an operation: it never runs once and answers, it
	// stays open. Documented by hand in openapi.ts; see ADR-015.
	yield* router.add(
		"GET",
		"/api/v1/workspaces/:workspaceId/events",
		handle(Effect.flatMap(WorkspaceDb, makeChangeStreamHandler)),
	);
});
