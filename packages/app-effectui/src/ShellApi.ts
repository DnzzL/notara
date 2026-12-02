import { Context, Data, Effect, Layer, Schema } from "effect";
import { api, setCurrentWorkspaceId } from "#rpc-client";

// Shell-slice reads/writes (search, trash, the page tree and its menus).
// Separate from NotaraApi so the NO-2 scaffold seam stays untouched; same
// flattening of failures to a string.
export class ShellApiError extends Data.TaggedError("ShellApiError")<{
	readonly message: string;
	readonly cause?: unknown;
}> {}

export const SearchHit = Schema.Struct({
	type: Schema.Literals(["page", "block"]),
	id: Schema.String,
	title: Schema.String,
	content: Schema.String,
	pageId: Schema.String,
});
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

const call = <A>(workspaceId: string, f: () => Promise<A>) =>
	Effect.tryPromise({
		try: () => {
			setCurrentWorkspaceId(workspaceId);
			return f();
		},
		catch: (e) =>
			new ShellApiError({
				message: e instanceof Error ? e.message : String(e),
				cause: e,
			}),
	});

const TrashContents = Schema.Struct({
	pages: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			title: Schema.String,
			deletedAt: Schema.NullOr(Schema.String),
		}),
	),
	databases: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			name: Schema.String,
			deletedAt: Schema.NullOr(Schema.String),
		}),
	),
	records: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			title: Schema.String,
			deletedAt: Schema.NullOr(Schema.String),
		}),
	),
});
const decodeTrash = Schema.decodeUnknownEffect(TrashContents);
const invalid = (e: Schema.SchemaError) =>
	new ShellApiError({ message: `invalid response: ${e.message}`, cause: e });

const decodeHits = Schema.decodeUnknownEffect(Schema.Array(SearchHit));

export const Template = Schema.Struct({
	id: Schema.String,
	title: Schema.String,
	icon: Schema.String,
	description: Schema.String,
});
export type Template = typeof Template.Type;
const decodeTemplates = Schema.decodeUnknownEffect(Schema.Array(Template));

export const Backlink = Schema.Struct({
	blockId: Schema.String,
	pageId: Schema.String,
	pageTitle: Schema.String,
	blockType: Schema.String,
	content: Schema.String,
});
export type Backlink = typeof Backlink.Type;
const decodeBacklinks = Schema.decodeUnknownEffect(Schema.Array(Backlink));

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
				call(workspaceId, () => api.globalSearch({ query })).pipe(
					Effect.flatMap((v) => decodeHits(v).pipe(Effect.mapError(invalid))),
				),
			trash: (workspaceId) =>
				call(workspaceId, () => api.listTrash()).pipe(
					Effect.flatMap((v) => decodeTrash(v).pipe(Effect.mapError(invalid))),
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
				call(workspaceId, () =>
					kind === "page"
						? api.restorePage({ id })
						: kind === "database"
							? api.restoreDatabase({ id })
							: api.restoreRecord({ id }),
				).pipe(Effect.asVoid),
			purge: (workspaceId, kind, id) =>
				call(workspaceId, () =>
					kind === "page"
						? api.purgePage({ id })
						: kind === "database"
							? api.purgeDatabase({ id })
							: api.purgeRecord({ id }),
				).pipe(Effect.asVoid),
			createPage: (workspaceId, templateId) =>
				call(workspaceId, () =>
					templateId === null
						? api.createPage({ title: "Untitled", parentId: null })
						: api.createPageFromTemplate({ templateId, parentId: null }),
				).pipe(Effect.map((page) => page.id)),
			updatePage: (workspaceId, id, patch) =>
				call(workspaceId, () => api.updatePage({ id, ...patch })).pipe(
					Effect.asVoid,
				),
			deletePage: (workspaceId, id) =>
				call(workspaceId, () => api.deletePage({ id })),
			// Parent first: reorderPages checks that every id shares the parent.
			// A move to the same parent would still stamp the page as edited.
			placePage: (workspaceId, { id, fromParentId, parentId, order }) =>
				call(workspaceId, async () => {
					if (fromParentId !== parentId) await api.movePage({ id, parentId });
					await api.reorderPages({ parentId, pageIds: [...order] });
				}),
			templates: (workspaceId) =>
				call(workspaceId, () => api.listTemplates()).pipe(
					Effect.flatMap((v) =>
						decodeTemplates(v).pipe(Effect.mapError(invalid)),
					),
				),
			lockedPageIds: (workspaceId) =>
				call(workspaceId, () => api.listLockedPageIds()),
			backlinks: (workspaceId, pageId) =>
				call(workspaceId, () => api.getBacklinks({ pageId })).pipe(
					Effect.flatMap((v) =>
						decodeBacklinks(v).pipe(Effect.mapError(invalid)),
					),
				),
			exportPage: (workspaceId, pageId, includeDatabases) =>
				call(workspaceId, () =>
					api.exportPage({ pageId, includeDatabases }),
				).pipe(Effect.map((r) => ({ title: r.title, markdown: r.markdown }))),
		}),
	);
}
