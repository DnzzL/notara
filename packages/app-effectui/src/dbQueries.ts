import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";
import { DbApi } from "./DbApi.ts";
import {
	DatabaseContents,
	DatabaseSummary,
	DatabasesTag,
	RecordsTag,
} from "./dbDomain.ts";
import { reportFailure } from "./failure.ts";

export class PageDatabases extends Query.Service<PageDatabases>()(
	"notara/PageDatabases",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: Schema.Array(DatabaseSummary),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, pageId }) =>
				api
					.pageDatabases(workspaceId, pageId)
					.pipe(Effect.mapError(reportFailure("listDatabases")));
		}),
	);
}

export class DatabaseRows extends Query.Service<DatabaseRows>()(
	"notara/DatabaseRows",
	{
		args: { workspaceId: Schema.String, databaseId: Schema.String },
		success: DatabaseContents,
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId }) =>
				api
					.contents(workspaceId, databaseId)
					.pipe(
						Effect.mapError(reportFailure("listFields+listRecords+listViews")),
					);
		}),
	);
}

/** Every database of the workspace: a view reference's or a relation's target. */
export class AllDatabases extends Query.Service<AllDatabases>()(
	"notara/AllDatabases",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(DatabaseSummary),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId }) =>
				api
					.allDatabases(workspaceId)
					.pipe(Effect.mapError(reportFailure("listAllDatabases")));
		}),
	);
}
