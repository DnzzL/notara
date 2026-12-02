import {
	Backlink as BacklinkRpc,
	SearchResult,
	type TypedApiClient,
} from "@notara/shared";
import { Context, Data, Effect, Layer, Schema, Struct } from "effect";
import { rpc } from "./rpc.ts";

// Shell-slice reads/writes (search, trash, the page tree and its menus).
// Separate from NotaraApi so the NO-2 scaffold seam stays untouched; same
// flattening of failures to a string.
export class ShellApiError extends Data.TaggedError("ShellApiError")<{
	readonly message: string;
	readonly cause?: unknown;
}> {}

export const SearchHit = Schema.Struct(
	Struct.pick(SearchResult.fields, [
		"type",
		"id",
		"title",
		"content",
		"pageId",
	]),
);
export type SearchHit = typeof SearchHit.Type;

export const TrashKind = Schema.Literals(["page", "database", "record"]);
export type TrashKind = typeof TrashKind.Type;

export const TrashItem = Schema.Struct({
	kind: TrashKind,
	id: Schema.String,
	label: Schema.String,
	deletedAt: Schema.NullOr(Schema.String),
});
export type TrashItem = typeof TrashItem.Type;

const call = <A>(workspaceId: string, f: (api: TypedApiClient) => Promise<A>) =>
	Effect.tryPromise({
		try: () => f(rpc(workspaceId)),
		catch: (e) =>
			new ShellApiError({
				message: e instanceof Error ? e.message : String(e),
				cause: e,
			}),
	});

// listTemplates answers an inline struct shared does not export, so this one
// stays written out (tsc checks it against the response in `templates`).
export const Template = Schema.Struct({
	id: Schema.String,
	title: Schema.String,
	icon: Schema.String,
	description: Schema.String,
});
export type Template = typeof Template.Type;

export const Backlink = Schema.Struct(BacklinkRpc.fields);
export type Backlink = typeof Backlink.Type;

export const PageMove = Schema.Struct({
	id: Schema.String,
	fromParentId: Schema.NullOr(Schema.String),
	parentId: Schema.NullOr(Schema.String),
	/** Every child of `parentId`, the moved page included, in display order. */
	order: Schema.Array(Schema.String),
});
export type PageMove = typeof PageMove.Type;

/** The fields a page edit may change; an absent field is left alone. */
export const PagePatch = Schema.Struct({
	title: Schema.optional(Schema.String),
	icon: Schema.optional(Schema.NullOr(Schema.String)),
	isFavorite: Schema.optional(Schema.Boolean),
});
export type PagePatch = typeof PagePatch.Type;

export class ShellApi extends Context.Service<
	ShellApi,
	{
		readonly search: (
			workspaceId: string,
			query: string,
		) => Effect.Effect<ReadonlyArray<SearchHit>, ShellApiError>;
		readonly trash: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<TrashItem>, ShellApiError>;
		readonly restore: (
			workspaceId: string,
			kind: TrashKind,
			id: string,
		) => Effect.Effect<void, ShellApiError>;
		readonly purge: (
			workspaceId: string,
			kind: TrashKind,
			id: string,
		) => Effect.Effect<void, ShellApiError>;
		/** Creates a page, blank or from a template; succeeds with its id. */
		readonly createPage: (
			workspaceId: string,
			templateId: string | null,
		) => Effect.Effect<string, ShellApiError>;
		readonly updatePage: (
			workspaceId: string,
			id: string,
			patch: PagePatch,
		) => Effect.Effect<void, ShellApiError>;
		/** Moves to the trash. */
		readonly deletePage: (
			workspaceId: string,
			id: string,
		) => Effect.Effect<void, ShellApiError>;
		/** Puts a page under `parentId`, its new siblings then in `order`. */
		readonly placePage: (
			workspaceId: string,
			move: PageMove,
		) => Effect.Effect<void, ShellApiError>;
		readonly templates: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<Template>, ShellApiError>;
		readonly lockedPageIds: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<string>, ShellApiError>;
		readonly backlinks: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<ReadonlyArray<Backlink>, ShellApiError>;
		readonly exportPage: (
			workspaceId: string,
			pageId: string,
			includeDatabases: boolean,
		) => Effect.Effect<
			{ readonly title: string; readonly markdown: string },
			ShellApiError
		>;
	}
>()("notara/ShellApi") {
	static readonly layer = Layer.succeed(
		ShellApi,
		ShellApi.of({
			search: (workspaceId, query) =>
				call(workspaceId, (api) => api.globalSearch({ query })),
			trash: (workspaceId) =>
				call(workspaceId, (api) => api.listTrash()).pipe(
					Effect.map((t) => [
						...t.pages.map((p) => ({
							kind: "page" as const,
							id: p.id,
							label: p.title,
							deletedAt: p.deletedAt,
						})),
						...t.databases.map((d) => ({
							kind: "database" as const,
							id: d.id,
							label: d.name,
							deletedAt: d.deletedAt,
						})),
						...t.records.map((r) => ({
							kind: "record" as const,
							id: r.id,
							label: r.title,
							deletedAt: r.deletedAt,
						})),
					]),
				),
			restore: (workspaceId, kind, id) =>
				call(workspaceId, (api) =>
					kind === "page"
						? api.restorePage({ id })
						: kind === "database"
							? api.restoreDatabase({ id })
							: api.restoreRecord({ id }),
				).pipe(Effect.asVoid),
			purge: (workspaceId, kind, id) =>
				call(workspaceId, (api) =>
					kind === "page"
						? api.purgePage({ id })
						: kind === "database"
							? api.purgeDatabase({ id })
							: api.purgeRecord({ id }),
				).pipe(Effect.asVoid),
			createPage: (workspaceId, templateId) =>
				call(workspaceId, (api) =>
					templateId === null
						? api.createPage({ title: "Untitled", parentId: null })
						: api.createPageFromTemplate({ templateId, parentId: null }),
				).pipe(Effect.map((page) => page.id)),
			updatePage: (workspaceId, id, patch) =>
				call(workspaceId, (api) => api.updatePage({ id, ...patch })).pipe(
					Effect.asVoid,
				),
			deletePage: (workspaceId, id) =>
				call(workspaceId, (api) => api.deletePage({ id })),
			// Parent first: reorderPages checks that every id shares the parent.
			// A move to the same parent would still stamp the page as edited.
			placePage: (workspaceId, { id, fromParentId, parentId, order }) =>
				call(workspaceId, async (api) => {
					if (fromParentId !== parentId) await api.movePage({ id, parentId });
					await api.reorderPages({ parentId, pageIds: [...order] });
				}),
			templates: (workspaceId) =>
				call(workspaceId, (api) => api.listTemplates()),
			lockedPageIds: (workspaceId) =>
				call(workspaceId, (api) => api.listLockedPageIds()),
			backlinks: (workspaceId, pageId) =>
				call(workspaceId, (api) => api.getBacklinks({ pageId })),
			exportPage: (workspaceId, pageId, includeDatabases) =>
				call(workspaceId, (api) =>
					api.exportPage({ pageId, includeDatabases }),
				).pipe(Effect.map((r) => ({ title: r.title, markdown: r.markdown }))),
		}),
	);
}
