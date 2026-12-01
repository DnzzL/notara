import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";
import { AdminApi } from "./AdminApi.ts";
import { AuthApi } from "./AuthApi.ts";
import {
	ApiKey,
	ApiKeysTag,
	AuditEntry,
	BackupListItem,
	BackupSettingsTag,
	BackupsTag,
	Member,
	MembersTag,
	S3Settings,
	WorkspaceDetails,
	WorkspacesTag,
} from "./adminDomain.ts";
import { reportFailure } from "./failure.ts";
import { NotaraApi } from "./NotaraApi.ts";

// Reads for the auth/workspaces/settings slice. Failures are flattened to a
// string, as in queries.ts.
export class MyWorkspaceDetails extends Query.Service<MyWorkspaceDetails>()(
	"notara/MyWorkspaceDetails",
	{
		success: Schema.Array(WorkspaceDetails),
		error: Schema.String,
		staleTime: "1 minute",
		tags: [WorkspacesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return () =>
				admin.workspaces.pipe(
					Effect.mapError(reportFailure("getMyWorkspaces")),
				);
		}),
	);
}

export class WorkspaceMembers extends Query.Service<WorkspaceMembers>()(
	"notara/WorkspaceMembers",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(Member),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [MembersTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId }) =>
				admin
					.members(workspaceId)
					.pipe(Effect.mapError(reportFailure("getWorkspaceMembers")));
		}),
	);
}

export class WorkspaceApiKeys extends Query.Service<WorkspaceApiKeys>()(
	"notara/WorkspaceApiKeys",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(ApiKey),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [ApiKeysTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId }) =>
				admin
					.apiKeys(workspaceId)
					.pipe(Effect.mapError(reportFailure("listApiKeys")));
		}),
	);
}

/** `keyId` "" = every key. Owner only: a member's call fails, which the view shows as empty. */
export class ApiAuditLog extends Query.Service<ApiAuditLog>()(
	"notara/ApiAuditLog",
	{
		args: { workspaceId: Schema.String, keyId: Schema.String },
		success: Schema.Array(AuditEntry),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [ApiKeysTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId, keyId }) =>
				admin
					.auditLog(workspaceId, keyId === "" ? null : keyId)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

/** Pages of a workspace, for the API-key "root page" picker. Reuses NotaraApi.pages. */
export class KeyRootPages extends Query.Service<KeyRootPages>()(
	"notara/KeyRootPages",
	{
		args: { workspaceId: Schema.String },
		success: Schema.Array(
			Schema.Struct({ id: Schema.String, title: Schema.String }),
		),
		error: Schema.String,
		staleTime: "30 seconds",
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return ({ workspaceId }) =>
				api.pages(workspaceId).pipe(
					Effect.map((pages) =>
						pages
							.filter((p) => !p.isDeleted)
							.map((p) => ({ id: p.id, title: p.title })),
					),
					Effect.mapError((e) => e.message),
				);
		}),
	);
}

export class BackupSettings extends Query.Service<BackupSettings>()(
	"notara/BackupSettings",
	{
		success: S3Settings,
		error: Schema.String,
		staleTime: "1 minute",
		tags: [BackupSettingsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return () => admin.backupSettings.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

export class BackupList extends Query.Service<BackupList>()(
	"notara/BackupList",
	{
		success: Schema.Array(BackupListItem),
		error: Schema.String,
		staleTime: "30 seconds",
		tags: [BackupsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return () => admin.backups.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

export class CurrentUser extends Query.Service<CurrentUser>()(
	"notara/CurrentUser",
	{
		success: Schema.NullOr(Schema.String),
		error: Schema.String,
		staleTime: "5 minutes",
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* AuthApi;
			return () => auth.currentUserId.pipe(Effect.mapError((e) => e.message));
		}),
	);
}
