import { Block, Page, Workspace as WorkspaceRpc } from "@notara/shared";
import { Schema, Struct } from "effect";

// The UI's models, derived from the schemas of @notara/shared (one effect
// install): a field renamed or retyped there changes these types.
// isDemo is optional here: a UI-built workspace (a fixture, the context) need
// not say; a server answer always does.
export const Workspace = Schema.Struct({
	...WorkspaceRpc.fields,
	isDemo: Schema.optional(WorkspaceRpc.fields.isDemo),
});
export type Workspace = typeof Workspace.Type;

// The last editor is optional here: only the header reads it.
export const PageSummary = Schema.Struct({
	...Struct.pick(Page.fields, [
		"id",
		"title",
		"icon",
		"parentId",
		"sortOrder",
		"isDeleted",
		"isFavorite",
	]),
	updatedBy: Schema.optional(Page.fields.updatedBy),
	updatedByKeyName: Schema.optional(Page.fields.updatedByKeyName),
});
export type PageSummary = typeof PageSummary.Type;

// `type` stays a string: the editor builds block types from menu entries, and
// createBlock/updateBlock take any string (the server validates).
export const BlockSummary = Schema.Struct({
	...Struct.pick(Block.fields, ["id", "content", "parentId", "index"]),
	type: Schema.String,
});
export type BlockSummary = typeof BlockSummary.Type;

/** Pages of one level, in display order. */
export const childrenOf = (
	pages: ReadonlyArray<PageSummary>,
	parentId: string | null,
): ReadonlyArray<PageSummary> =>
	pages
		.filter((p) => !p.isDeleted && p.parentId === parentId)
		.toSorted((a, b) => a.sortOrder - b.sortOrder);

// ── Public pages, instance, admin ────────────────────────────────────────────

export const SessionUser = Schema.Struct({
	id: Schema.String,
	emailDomain: Schema.NullOr(Schema.String),
	// A demo visitor (better-auth anonymous user), not a real account.
	isAnonymous: Schema.Boolean,
});
export type SessionUser = typeof SessionUser.Type;

export const InstanceInfo = Schema.Struct({
	version: Schema.String,
	licence: Schema.String,
	sourceUrl: Schema.String,
	demoMode: Schema.optional(Schema.Boolean),
});
export type InstanceInfo = typeof InstanceInfo.Type;

export const PublicDatabase = Schema.Struct({
	fields: Schema.Array(
		Schema.Struct({ id: Schema.String, name: Schema.String }),
	),
	records: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			title: Schema.String,
			values: Schema.Record(Schema.String, Schema.Unknown),
		}),
	),
});
export type PublicDatabase = typeof PublicDatabase.Type;

export const PublicPageData = Schema.Struct({
	page: Schema.Struct({
		id: Schema.String,
		title: Schema.String,
		icon: Schema.NullOr(Schema.String),
		coverUrl: Schema.NullOr(Schema.String),
	}),
	blocks: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			type: Schema.String,
			content: Schema.String,
			parentId: Schema.optional(Schema.NullOr(Schema.String)),
		}),
	),
	databases: Schema.Record(Schema.String, PublicDatabase),
	orphanDatabaseIds: Schema.Array(Schema.String),
});
export type PublicPageData = typeof PublicPageData.Type;

export const AdminData = Schema.Struct({
	users: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			name: Schema.String,
			email: Schema.String,
			createdAt: Schema.String,
			workspace_count: Schema.Number,
		}),
	),
	workspaces: Schema.Array(
		Schema.Struct({
			id: Schema.String,
			name: Schema.String,
			slug: Schema.String,
			created_at: Schema.String,
			member_count: Schema.Number,
		}),
	),
});
export type AdminData = typeof AdminData.Type;

/** `- name: summary` lines under a `## <title>` heading of /llms.txt. */
const llmsSection = (txt: string, title: string) =>
	(txt.split(`## ${title}`)[1] ?? "")
		.split("\n## ")[0]!
		.split("\n")
		.filter((l) => l.startsWith("- "))
		.map((l) => l.slice(2));

/** Null when the text is not the generated file (an SPA fallback has no list). */
export const parseOperations = (txt: string) => {
	const read = llmsSection(txt, "Read operations");
	return read.length === 0
		? null
		: { read, write: llmsSection(txt, "Write operations") };
};

/** Nesting depth of each block: a child follows its parent in the list. */
export const blockDepths = (
	blocks: ReadonlyArray<{ id: string; parentId?: string | null | undefined }>,
): ReadonlyMap<string, number> => {
	const depths = new Map<string, number>();
	for (const b of blocks)
		depths.set(b.id, b.parentId ? (depths.get(b.parentId) ?? -1) + 1 : 0);
	return depths;
};

/** Point attachment URLs at the route that serves a shared page's files. */
export const rewriteAttachmentUrls = (content: string, token: string): string =>
	content.replace(
		/\/api\/public\/pages\/[^/"'\s]+\/attachments\/[a-zA-Z0-9._-]+|(?:\.\.\/)*\/?attachments\/([a-zA-Z0-9._-]+)/g,
		(match, fileName: string | undefined) =>
			fileName === undefined
				? match
				: `/api/public/pages/${encodeURIComponent(token)}/attachments/${fileName}`,
	);
