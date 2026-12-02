import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { MembersTag } from "./adminDomain.ts";
import { reportFailure } from "./failure.ts";
import { Member, PagePermissions, ShareApi } from "./ShareApi.ts";
import {
	Backlink,
	SearchHit,
	ShellApi,
	Template,
	TrashItem,
} from "./ShellApi.ts";

export const TrashTag = Query.Tag("trash");
/** A page's ACL; a write also changes which pages show a lock. */
export const AclTag = Query.Tag("acl");
export const ShareTag = Query.Tag("share");

// Same key as the old front: the last 5 pages opened, newest first.
export const RECENT_PAGES_KEY = "notara:recentPages";

export const readRecentPageIds = (): ReadonlyArray<string> => {
	try {
		const ids: unknown = JSON.parse(
			localStorage.getItem(RECENT_PAGES_KEY) ?? "[]",
		);
		return Array.isArray(ids)
			? ids.filter((id): id is string => typeof id === "string")
			: [];
	} catch {
		return [];
	}
};

export const rememberRecentPage = (pageId: string) => {
	try {
		localStorage.setItem(
			RECENT_PAGES_KEY,
			JSON.stringify(
				[pageId, ...readRecentPageIds().filter((id) => id !== pageId)].slice(
					0,
					5,
				),
			),
		);
	} catch {
		// Storage full or blocked: the palette just lists fewer recent pages.
	}
};

/** Read again on every open: another tab may have opened pages since. */
export class RecentPageIds extends Query.Service<RecentPageIds>()(
	"notara/RecentPageIds",
	{ success: Schema.Array(Schema.String), staleTime: 0 },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() => Effect.sync(readRecentPageIds)),
	);
}

export class SearchPages extends Query.Service<SearchPages>()(
	"notara/SearchPages",
	{
		args: { workspaceId: Schema.String, query: Schema.String },
		success: Schema.Array(SearchHit),
		error: Schema.String,
		staleTime: "10 seconds",
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, query }) =>
				api
					.search(workspaceId, query)
					.pipe(Effect.mapError(reportFailure("globalSearch")));
		}),
	);
}

export class TrashContents extends Query.Service<TrashContents>()(
	"notara/TrashContents",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(TrashItem),
		error: Schema.String,
		staleTime: 0,
		tags: [TrashTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId }) =>
				api
					.trash(workspaceId)
					.pipe(Effect.mapError(reportFailure("listTrash")));
		}),
	);
}

export class Templates extends Query.Service<Templates>()("notara/Templates", {
	args: { workspaceId: Schema.String },
	success: Schema.Array(Template),
	error: Schema.String,
	staleTime: "5 minutes",
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId }) =>
				api.templates(workspaceId).pipe(Effect.mapError((e) => e.message));
		}),
	);
}

export class LockedPageIds extends Query.Service<LockedPageIds>()(
	"notara/LockedPageIds",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(Schema.String),
		error: Schema.String,
		staleTime: "1 minute",
		tags: [AclTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId }) =>
				api
					.lockedPageIds(workspaceId)
					.pipe(Effect.mapError(reportFailure("listLockedPageIds")));
		}),
	);
}

export class PageBacklinks extends Query.Service<PageBacklinks>()(
	"notara/PageBacklinks",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: Schema.Array(Backlink),
		error: Schema.String,
		staleTime: 0,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShellApi;
			return ({ workspaceId, pageId }) =>
				api
					.backlinks(workspaceId, pageId)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

export class PageAcl extends Query.Service<PageAcl>()("notara/PageAcl", {
	args: { workspaceId: Schema.String, pageId: Schema.String },
	success: PagePermissions,
	error: Schema.String,
	staleTime: 0,
	tags: [AclTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShareApi;
			return ({ workspaceId, pageId }) =>
				api
					.permissions(workspaceId, pageId)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

// Not adminQueries' key: one key is one cache entry, and these rows carry no role.
export class WorkspaceMembers extends Query.Service<WorkspaceMembers>()(
	"notara/ShareMembers",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(Member),
		error: Schema.String,
		staleTime: "1 minute",
		// Settings' member writes invalidate it too.
		tags: [MembersTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShareApi;
			return ({ workspaceId }) =>
				api.members(workspaceId).pipe(Effect.mapError((e) => e.message));
		}),
	);
}

export class CanManagePage extends Query.Service<CanManagePage>()(
	"notara/CanManagePage",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: Schema.Boolean,
		error: Schema.String,
		staleTime: 0,
		tags: [AclTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShareApi;
			return ({ workspaceId, pageId }) =>
				api
					.canManage(workspaceId, pageId)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

export class PageShareToken extends Query.Service<PageShareToken>()(
	"notara/PageShareToken",
	{
		args: { workspaceId: Schema.String, pageId: Schema.String },
		success: Schema.NullOr(Schema.String),
		error: Schema.String,
		staleTime: 0,
		tags: [ShareTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* ShareApi;
			return ({ workspaceId, pageId }) =>
				api
					.shareToken(workspaceId, pageId)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}
