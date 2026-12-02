import type { FieldType, TypedApiClient } from "@notara/shared";
import { Context, Data, Effect, Layer } from "effect";
import type {
	DatabaseContents,
	DatabaseSummary,
	FieldPatch,
	NewField,
	NewView,
	SavedView,
	ViewPatch,
} from "./dbDomain.ts";
import { rpc } from "./rpc.ts";

// Database-view reads/writes, through the existing typed client. Separate
// service like ShellApi; same flattening of failures to a string.
export class DbApiError extends Data.TaggedError("DbApiError")<{
	readonly message: string;
	readonly cause?: unknown;
}> {}

const call = <A>(workspaceId: string, f: (api: TypedApiClient) => Promise<A>) =>
	Effect.tryPromise({
		try: () => f(rpc(workspaceId)),
		catch: (e) =>
			new DbApiError({
				message: e instanceof Error ? e.message : String(e),
				cause: e,
			}),
	});

export class DbApi extends Context.Service<
	DbApi,
	{
		readonly pageDatabases: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<ReadonlyArray<DatabaseSummary>, DbApiError>;
		readonly contents: (
			workspaceId: string,
			databaseId: string,
		) => Effect.Effect<DatabaseContents, DbApiError>;
		/** `value` is the stored string (the field type's encoding). */
		readonly setValue: (
			workspaceId: string,
			recordId: string,
			fieldId: string,
			value: string,
		) => Effect.Effect<void, DbApiError>;
		/**
		 * A new record, with one value set (a board column's) when given.
		 * Succeeds with its id.
		 */
		readonly createRecord: (
			workspaceId: string,
			databaseId: string,
			initial: { readonly fieldId: string; readonly value: string } | null,
		) => Effect.Effect<string, DbApiError>;
		readonly createField: (
			workspaceId: string,
			databaseId: string,
			field: NewField,
		) => Effect.Effect<void, DbApiError>;
		readonly updateField: (
			workspaceId: string,
			id: string,
			patch: FieldPatch,
		) => Effect.Effect<void, DbApiError>;
		readonly deleteField: (
			workspaceId: string,
			id: string,
		) => Effect.Effect<void, DbApiError>;
		/** The properties' new order: every field id of the database. */
		readonly reorderFields: (
			workspaceId: string,
			databaseId: string,
			fieldIds: ReadonlyArray<string>,
		) => Effect.Effect<void, DbApiError>;
		/** The title column's label and visibility. */
		readonly updateDatabase: (
			workspaceId: string,
			id: string,
			patch: {
				readonly titleLabel?: string | undefined;
				readonly titleHidden?: boolean | undefined;
			},
		) => Effect.Effect<void, DbApiError>;
		readonly renameRecord: (
			workspaceId: string,
			id: string,
			title: string,
		) => Effect.Effect<void, DbApiError>;
		/** The record's page, created the first time. Succeeds with its id. */
		readonly openRecordAsPage: (
			workspaceId: string,
			recordId: string,
		) => Effect.Effect<string, DbApiError>;
		/** Every database of the workspace: a view reference's or a relation's target. */
		readonly allDatabases: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<DatabaseSummary>, DbApiError>;
		/** An "Untitled" database on the page (shown after its blocks). */
		readonly createDatabase: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<void, DbApiError>;
		readonly deleteDatabase: (
			workspaceId: string,
			id: string,
		) => Effect.Effect<void, DbApiError>;
		/** Succeeds with the view as stored. */
		readonly createView: (
			workspaceId: string,
			databaseId: string,
			view: NewView,
		) => Effect.Effect<SavedView, DbApiError>;
		readonly updateView: (
			workspaceId: string,
			id: string,
			patch: ViewPatch,
		) => Effect.Effect<void, DbApiError>;
		readonly deleteView: (
			workspaceId: string,
			id: string,
		) => Effect.Effect<void, DbApiError>;
	}
>()("notara/DbApi") {
	static readonly layer = Layer.succeed(
		DbApi,
		DbApi.of({
			pageDatabases: (workspaceId, pageId) =>
				call(workspaceId, (api) => api.listDatabases({ pageId })).pipe(
					Effect.map((dbs) =>
						dbs
							.filter((d) => !d.isDeleted)
							.toSorted((a, b) => a.sortOrder - b.sortOrder),
					),
				),
			contents: (workspaceId, databaseId) =>
				call(workspaceId, async (api): Promise<DatabaseContents> => {
					const [fields, rows, views] = await Promise.all([
						api.listFields({ databaseId }),
						api.listRecordsWithValues({ databaseId }),
						api.listViews({ databaseId }),
					]);
					const targets = [
						...new Set(
							fields.flatMap((f) =>
								f.type === "relation" && f.relationTargetDbId !== null
									? [f.relationTargetDbId]
									: [],
							),
						),
					];
					const related = await Promise.all(
						targets.map((id) => api.listRecords({ databaseId: id })),
					);
					const relationTitles = Object.fromEntries(
						related.flat().map((r) => [r.id, r.title]),
					);
					const relationRecords = Object.fromEntries(
						targets.map((id, i) => [
							id,
							(related[i] ?? []).map((r) => ({ id: r.id, title: r.title })),
						]),
					);
					return {
						fields: fields.toSorted((a, b) => a.sortOrder - b.sortOrder),
						rows,
						views,
						relationTitles,
						relationRecords,
					};
				}),
			setValue: (workspaceId, recordId, fieldId, value) =>
				call(workspaceId, (api) =>
					api.updateFieldValue({ recordId, fieldId, value }),
				).pipe(Effect.asVoid),
			createRecord: (workspaceId, databaseId, initial) =>
				call(workspaceId, async (api) => {
					const record = await api.createRecord({ databaseId, title: "" });
					if (initial !== null)
						await api.updateFieldValue({ recordId: record.id, ...initial });
					return record.id;
				}),
			createField: (workspaceId, databaseId, field) =>
				call(workspaceId, (api) =>
					api.createField({
						databaseId,
						...field,
						type: field.type as FieldType,
					}),
				).pipe(Effect.asVoid),
			updateField: (workspaceId, id, { type, ...patch }) =>
				call(workspaceId, (api) =>
					api.updateField({
						id,
						...patch,
						...(type === undefined ? {} : { type: type as FieldType }),
					}),
				).pipe(Effect.asVoid),
			deleteField: (workspaceId, id) =>
				call(workspaceId, (api) => api.deleteField({ id })).pipe(Effect.asVoid),
			reorderFields: (workspaceId, databaseId, fieldIds) =>
				call(workspaceId, (api) =>
					api.reorderFields({ databaseId, fieldIds }),
				).pipe(Effect.asVoid),
			updateDatabase: (workspaceId, id, patch) =>
				call(workspaceId, (api) => api.updateDatabase({ id, ...patch })).pipe(
					Effect.asVoid,
				),
			renameRecord: (workspaceId, id, title) =>
				call(workspaceId, (api) => api.updateRecord({ id, title })).pipe(
					Effect.asVoid,
				),
			openRecordAsPage: (workspaceId, recordId) =>
				call(workspaceId, (api) => api.openRecordAsPage({ recordId })).pipe(
					Effect.map((r) => r.pageId),
				),
			allDatabases: (workspaceId) =>
				call(workspaceId, (api) => api.listAllDatabases()).pipe(
					Effect.map((dbs) => dbs.filter((d) => !d.isDeleted)),
				),
			createDatabase: (workspaceId, pageId) =>
				call(workspaceId, (api) =>
					api.createDatabase({ pageId, name: "Untitled" }),
				).pipe(Effect.asVoid),
			deleteDatabase: (workspaceId, id) =>
				call(workspaceId, (api) => api.deleteDatabase({ id })).pipe(
					Effect.asVoid,
				),
			createView: (workspaceId, databaseId, view) =>
				call(workspaceId, (api) => api.createView({ databaseId, ...view })),
			updateView: (workspaceId, id, patch) =>
				call(workspaceId, (api) => api.updateView({ id, ...patch })).pipe(
					Effect.asVoid,
				),
			deleteView: (workspaceId, id) =>
				call(workspaceId, (api) => api.deleteView({ id })).pipe(Effect.asVoid),
		}),
	);
}
