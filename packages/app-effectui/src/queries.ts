import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";
import { WorkspacesTag } from "./adminDomain.ts";
import {
	AdminData,
	BlockSummary,
	InstanceInfo,
	PageSummary,
	PublicPageData,
	Workspace,
} from "./domain.ts";
import { reportFailure } from "./failure.ts";
import { NotaraApi } from "./NotaraApi.ts";

export const PagesTag = Query.Tag("pages");

export class MyWorkspaces extends Query.Service<MyWorkspaces>()(
	"notara/MyWorkspaces",
	{
		success: Schema.Array(Workspace),
		error: Schema.String,
		staleTime: "1 minute",
		tags: [WorkspacesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return () =>
				api.workspaces.pipe(Effect.mapError(reportFailure("getMyWorkspaces")));
		}),
	);
}

export class WorkspacePages extends Query.Service<WorkspacePages>()(
	"notara/WorkspacePages",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(PageSummary),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [PagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ workspaceId }) =>
				api
					.pages(workspaceId)
					.pipe(Effect.mapError(reportFailure("listPages")));
		}),
	);
}

export class PageBlocks extends Query.Service<PageBlocks>()(
	"notara/PageBlocks",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: Schema.Array(BlockSummary),
		error: Schema.String,
		staleTime: "30 seconds",
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ workspaceId, pageId }) =>
				api
					.blocks(workspaceId, pageId)
					.pipe(Effect.mapError(reportFailure("listBlocks")));
		}),
	);
}

export class Instance extends Query.Service<Instance>()("notara/Instance", {
	success: InstanceInfo,
	error: Schema.String,
	staleTime: "5 minutes",
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return () => api.instanceInfo.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

// Every refusal is the same string on purpose: the reader is told the link does
// not work, never why.
export class SharedPage extends Query.Service<SharedPage>()(
	"notara/SharedPage",
	{
		args: { token: Schema.String },
		success: PublicPageData,
		error: Schema.String,
		staleTime: "30 seconds",
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ token }) =>
				api.publicPage(token).pipe(Effect.mapError(() => "gone"));
		}),
	);
}

export class LlmsTxt extends Query.Service<LlmsTxt>()("notara/LlmsTxt", {
	success: Schema.String,
	error: Schema.String,
	staleTime: "5 minutes",
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return () => api.llmsTxt.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

/** Fails with "forbidden" for a non-admin: an answer, not a failure to report. */
export class AdminDirectory extends Query.Service<AdminDirectory>()(
	"notara/AdminDirectory",
	{ success: AdminData, error: Schema.String, staleTime: "Infinity" },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return () =>
				api.adminData.pipe(
					Effect.mapError((e) => (e.status === 403 ? "forbidden" : e.message)),
				);
		}),
	);
}
