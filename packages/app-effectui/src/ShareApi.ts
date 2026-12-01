import { Context, Data, Effect, Layer, Schema } from "effect";
import { api, setCurrentWorkspaceId } from "#rpc-client";

// Who can see a page: its ACL (direct and inherited grants, revisioned), the
// workspace's members to grant to, and the public link. Same flattening of
// failures as ShellApi, plus one fact the UI acts on: a stale revision.
export class ShareApiError extends Data.TaggedError("ShareApiError")<{
	readonly message: string;
	/** The ACL changed since the revision the write was based on. */
	readonly stale: boolean;
}> {}

export const AclRelation = Schema.Literals(["owner", "editor", "viewer"]);
export type AclRelation = typeof AclRelation.Type;

export const Subject = Schema.Union([
	Schema.Struct({ type: Schema.Literal("user"), id: Schema.String }),
	Schema.Struct({
		type: Schema.Literal("workspace"),
		id: Schema.String,
		relation: Schema.Literal("member"),
	}),
	Schema.Struct({ type: Schema.Literal("public") }),
]);
export type Subject = typeof Subject.Type;

export const AclEntry = Schema.Struct({
	relation: AclRelation,
	subject: Subject,
});
export type AclEntry = typeof AclEntry.Type;

export const PagePermissions = Schema.Struct({
	direct: Schema.Array(AclEntry),
	inheritedFromPageId: Schema.NullOr(Schema.String),
	inherited: Schema.Array(AclEntry),
	revision: Schema.String,
});
export type PagePermissions = typeof PagePermissions.Type;

export const Member = Schema.Struct({
	userId: Schema.String,
	name: Schema.String,
	email: Schema.String,
});
export type Member = typeof Member.Type;

/** One atomic ACL write: grants to set, subjects to drop. */
export const AclWrite = Schema.Struct({
	set: Schema.Array(Schema.Struct({ subject: Subject, relation: AclRelation })),
	remove: Schema.Array(Schema.Struct({ subject: Subject })),
});
export type AclWrite = typeof AclWrite.Type;

const decodePermissions = Schema.decodeUnknownEffect(PagePermissions);
const decodeMembers = Schema.decodeUnknownEffect(Schema.Array(Member));

const call = <A>(workspaceId: string, f: () => Promise<A>) =>
	Effect.tryPromise({
		try: () => {
			setCurrentWorkspaceId(workspaceId);
			return f();
		},
		catch: (e) => {
			const message = e instanceof Error ? e.message : String(e);
			return new ShareApiError({
				message,
				stale: message.includes("changed since revision"),
			});
		},
	});

const invalid = (e: Schema.SchemaError) =>
	new ShareApiError({ message: e.message, stale: false });

export class ShareApi extends Context.Service<
	ShareApi,
	{
		readonly permissions: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<PagePermissions, ShareApiError>;
		readonly members: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<Member>, ShareApiError>;
		/** Whether the viewer may change the page's sharing (owner relation). */
		readonly canManage: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<boolean, ShareApiError>;
		/** Fails with `stale` when the ACL moved past `revision`. */
		readonly writePermissions: (
			workspaceId: string,
			pageId: string,
			revision: string,
			write: AclWrite,
		) => Effect.Effect<void, ShareApiError>;
		/** The public link's token, or null when the page is not on the web. */
		readonly shareToken: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<string | null, ShareApiError>;
		readonly setSharing: (
			workspaceId: string,
			pageId: string,
			enabled: boolean,
		) => Effect.Effect<string | null, ShareApiError>;
	}
>()("notara/ShareApi") {
	static readonly layer = Layer.succeed(
		ShareApi,
		ShareApi.of({
			permissions: (workspaceId, pageId) =>
				call(workspaceId, () => api.getPagePermissions({ pageId })).pipe(
					Effect.flatMap((v) =>
						decodePermissions(v).pipe(Effect.mapError(invalid)),
					),
				),
			members: (workspaceId) =>
				call(workspaceId, () => api.getWorkspaceMembers({ workspaceId })).pipe(
					Effect.flatMap((v) =>
						decodeMembers(v).pipe(Effect.mapError(invalid)),
					),
				),
			canManage: (workspaceId, pageId) =>
				call(workspaceId, () =>
					api.checkPagePermission({ pageId, relation: "owner" }),
				).pipe(Effect.map((r) => r.allowed)),
			writePermissions: (workspaceId, pageId, revision, write) =>
				call(workspaceId, () =>
					api.writePagePermissions({
						pageId,
						set: [...write.set],
						remove: [...write.remove],
						ifRevision: revision,
					}),
				).pipe(Effect.asVoid),
			shareToken: (workspaceId, pageId) =>
				call(workspaceId, () => api.getPageShare({ pageId })),
			setSharing: (workspaceId, pageId, enabled) =>
				call(workspaceId, () => api.setPageSharing({ pageId, enabled })),
		}),
	);
}
