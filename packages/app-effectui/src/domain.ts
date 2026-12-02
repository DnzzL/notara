import { Schema } from "effect";
import { Role } from "./adminDomain.ts";

// Only the fields the slice reads. Own schemas (Effect 4.1.6) instead of
// @notara/shared's (Effect 4.0.0): the two Schema runtimes must not meet.
export const Workspace = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	slug: Schema.String,
	role: Role,
	// The invite link's token; only an owner is sent one.
	inviteToken: Schema.NullOr(Schema.String),
	isDemo: Schema.optional(Schema.Boolean),
});
export type Workspace = typeof Workspace.Type;

export const PageSummary = Schema.Struct({
	id: Schema.String,
	title: Schema.String,
	icon: Schema.NullOr(Schema.String),
	parentId: Schema.NullOr(Schema.String),
	sortOrder: Schema.Number,
	isDeleted: Schema.Boolean,
	isFavorite: Schema.Boolean,
	// Last editor: a member's user id, or the API key's name when a key wrote.
	updatedBy: Schema.optional(Schema.NullOr(Schema.String)),
	updatedByKeyName: Schema.optional(Schema.NullOr(Schema.String)),
});
export type PageSummary = typeof PageSummary.Type;

export const BlockSummary = Schema.Struct({
	id: Schema.String,
	type: Schema.String,
	content: Schema.String,
	parentId: Schema.NullOr(Schema.String),
	index: Schema.Number,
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
