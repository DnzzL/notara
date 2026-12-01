import { Context, Effect, Layer, Schema, Struct } from "effect";
import { restCall } from "#rest-client";
import { api, setCurrentWorkspaceId } from "#rpc-client";
import {
	ApiKey,
	ApiKeyCreated,
	type ApiKeyScope,
	AuditEntry,
	BackupListItem,
	BackupResult,
	DEFAULT_S3_SETTINGS,
	ImportSummary,
	Member,
	S3Settings,
	WorkspaceDetails,
} from "./adminDomain.ts";
import { NotaraApiError } from "./NotaraApi.ts";

// Workspaces, members, API keys, backups, import: everything the settings
// slice reads or writes. Every failure is flattened to a string, as in
// NotaraApi. Workspace-scoped calls take the workspace id and pin it on the
// transport first (the existing client sends it as X-Workspace-Id).
const call = <A>(f: () => Promise<A>) =>
	Effect.tryPromise({
		try: f,
		catch: (e) =>
			new NotaraApiError({
				message: e instanceof Error ? e.message : String(e),
				cause: e,
			}),
	});

const decoded =
	<S extends Schema.Decoder<unknown>>(schema: S) =>
	(value: unknown) =>
		Schema.decodeUnknownEffect(schema)(value).pipe(
			Effect.mapError(
				(e) =>
					new NotaraApiError({
						message: `invalid response: ${e.message}`,
						cause: e,
					}),
			),
		) as Effect.Effect<S["Type"], NotaraApiError>;

const scoped = <A>(workspaceId: string, f: () => Promise<A>) =>
	call(async () => {
		setCurrentWorkspaceId(workspaceId);
		return await f();
	});

const decodeWorkspace = decoded(WorkspaceDetails);
const decodeWorkspaces = decoded(Schema.Array(WorkspaceDetails));
const decodeMembers = decoded(Schema.Array(Member));
const decodeKeys = decoded(Schema.Array(ApiKey));
const decodeKeyCreated = decoded(ApiKeyCreated);
const decodeAudit = decoded(Schema.Array(AuditEntry));
const decodeSettings = decoded(
	S3Settings.mapFields(Struct.map(Schema.optionalKey)),
);
const decodeBackups = decoded(Schema.Array(BackupListItem));
const decodeBackupResult = decoded(BackupResult);
const decodeImport = decoded(ImportSummary);
const decodeSnapshot = decoded(Schema.Struct({ snapshot: Schema.String }));

export class AdminApi extends Context.Service<
	AdminApi,
	{
		readonly workspaces: Effect.Effect<
			ReadonlyArray<WorkspaceDetails>,
			NotaraApiError
		>;
		readonly createWorkspace: (
			name: string,
			slug: string,
		) => Effect.Effect<WorkspaceDetails, NotaraApiError>;
		readonly joinWorkspace: (
			inviteToken: string,
		) => Effect.Effect<WorkspaceDetails, NotaraApiError>;
		readonly members: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<Member>, NotaraApiError>;
		readonly removeMember: (
			workspaceId: string,
			userId: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly inviteByEmail: (
			workspaceId: string,
			email: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly regenerateInviteLink: (
			workspaceId: string,
		) => Effect.Effect<string, NotaraApiError>;
		readonly apiKeys: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<ApiKey>, NotaraApiError>;
		readonly createApiKey: (
			workspaceId: string,
			input: {
				readonly name: string;
				readonly scope: ApiKeyScope;
				readonly rootPageId: string | null;
			},
		) => Effect.Effect<ApiKeyCreated, NotaraApiError>;
		readonly revokeApiKey: (
			workspaceId: string,
			id: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly auditLog: (
			workspaceId: string,
			keyId: string | null,
		) => Effect.Effect<ReadonlyArray<AuditEntry>, NotaraApiError>;
		readonly backupSettings: Effect.Effect<S3Settings, NotaraApiError>;
		readonly saveBackupSettings: (
			settings: S3Settings,
		) => Effect.Effect<void, NotaraApiError>;
		readonly backups: Effect.Effect<
			ReadonlyArray<BackupListItem>,
			NotaraApiError
		>;
		readonly triggerBackup: Effect.Effect<BackupResult, NotaraApiError>;
		/** Resolves with the safety snapshot's key once the server accepted it. */
		readonly restoreBackup: (
			key: string,
		) => Effect.Effect<string, NotaraApiError>;
		/** True once /health answers: the server is back after a restore. */
		readonly serverIsUp: Effect.Effect<boolean>;
		readonly importNotion: (
			workspaceId: string,
			file: File,
		) => Effect.Effect<ImportSummary, NotaraApiError>;
	}
>()("notara/AdminApi") {
	static readonly layer = Layer.succeed(
		AdminApi,
		AdminApi.of({
			workspaces: call(() => api.getMyWorkspaces()).pipe(
				Effect.flatMap(decodeWorkspaces),
			),
			createWorkspace: (name, slug) =>
				call(() => api.createWorkspace({ name, slug })).pipe(
					Effect.flatMap(decodeWorkspace),
				),
			joinWorkspace: (inviteToken) =>
				call(() => api.joinWorkspaceByToken({ inviteToken })).pipe(
					Effect.flatMap(decodeWorkspace),
				),
			members: (workspaceId) =>
				call(() => api.getWorkspaceMembers({ workspaceId })).pipe(
					Effect.flatMap(decodeMembers),
				),
			removeMember: (workspaceId, userId) =>
				call(() => api.removeMember({ workspaceId, userId })),
			inviteByEmail: (workspaceId, email) =>
				call(() => api.inviteMemberByEmail({ workspaceId, email })),
			regenerateInviteLink: (workspaceId) =>
				call(() => api.regenerateInviteLink({ workspaceId })).pipe(
					Effect.map((r) => r.inviteToken),
				),
			apiKeys: (workspaceId) =>
				scoped(workspaceId, () => api.listApiKeys()).pipe(
					Effect.flatMap(decodeKeys),
				),
			createApiKey: (workspaceId, input) =>
				scoped(workspaceId, () => api.createApiKey(input)).pipe(
					Effect.flatMap(decodeKeyCreated),
				),
			revokeApiKey: (workspaceId, id) =>
				scoped(workspaceId, () => api.revokeApiKey({ id })),
			auditLog: (workspaceId, keyId) =>
				scoped(workspaceId, () =>
					api.listAuditLog(keyId === null ? {} : { keyId }),
				).pipe(Effect.flatMap(decodeAudit)),
			backupSettings: call(() => restCall<unknown>("/api/settings")).pipe(
				Effect.flatMap(decodeSettings),
				Effect.map((partial) => ({ ...DEFAULT_S3_SETTINGS, ...partial })),
			),
			saveBackupSettings: (settings) =>
				call(() =>
					restCall("/api/settings", {
						method: "POST",
						body: JSON.stringify(settings),
					}),
				).pipe(Effect.asVoid),
			backups: call(() => restCall<unknown>("/api/backup/list")).pipe(
				Effect.flatMap(decodeBackups),
			),
			triggerBackup: call(() =>
				restCall<unknown>("/api/backup/trigger", { method: "POST" }),
			).pipe(Effect.flatMap(decodeBackupResult)),
			restoreBackup: (key) =>
				call(() =>
					restCall<unknown>("/api/backup/restore", {
						method: "POST",
						body: JSON.stringify({ key }),
					}),
				).pipe(
					Effect.flatMap(decodeSnapshot),
					Effect.map((r) => r.snapshot),
				),
			// Raw fetch on purpose: this polls a server that is expected to be
			// down, so a transport that fails loudly is the wrong tool.
			serverIsUp: Effect.promise(() =>
				fetch("/health", { cache: "no-store" }).then(
					(r) => r.ok,
					() => false,
				),
			),
			importNotion: (workspaceId, file) =>
				scoped(workspaceId, () =>
					restCall<unknown>("/import-notion", {
						method: "POST",
						headers: {
							"Content-Type": "application/zip",
							"Content-Disposition": `attachment; filename="${file.name}"`,
						},
						body: file,
					}),
				).pipe(Effect.flatMap(decodeImport)),
		}),
	);
}
