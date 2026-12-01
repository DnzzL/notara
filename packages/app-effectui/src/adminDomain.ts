import { Query } from "@effect/ui";
import { Schema } from "effect";

// Cache tags: a write that changes a list invalidates the queries tagged with it.
export const WorkspacesTag = Query.Tag("notara/workspaces");
export const MembersTag = Query.Tag("notara/members");
export const ApiKeysTag = Query.Tag("notara/api-keys");
export const BackupsTag = Query.Tag("notara/backups");
export const BackupSettingsTag = Query.Tag("notara/backup-settings");

// Own schemas for the auth/workspace/settings slice (see domain.ts for why the
// shared ones are not reused).
export const Role = Schema.Literals(["owner", "member"]);

export const WorkspaceDetails = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	slug: Schema.String,
	role: Role,
	inviteToken: Schema.NullOr(Schema.String),
});
export type WorkspaceDetails = typeof WorkspaceDetails.Type;

export const Member = Schema.Struct({
	userId: Schema.String,
	name: Schema.String,
	email: Schema.String,
	role: Role,
});
export type Member = typeof Member.Type;

export const ApiKeyScope = Schema.Literals(["read", "write"]);
export type ApiKeyScope = typeof ApiKeyScope.Type;

export const ApiKey = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	keyPrefix: Schema.String,
	scope: ApiKeyScope,
	rootPageId: Schema.NullOr(Schema.String),
	createdAt: Schema.String,
	lastUsedAt: Schema.NullOr(Schema.String),
});
export type ApiKey = typeof ApiKey.Type;

export const ApiKeyCreated = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	keyPrefix: Schema.String,
	scope: ApiKeyScope,
	rootPageId: Schema.NullOr(Schema.String),
	rawKey: Schema.String,
	createdAt: Schema.String,
});
export type ApiKeyCreated = typeof ApiKeyCreated.Type;

export const AuditEntry = Schema.Struct({
	id: Schema.String,
	at: Schema.String,
	keyId: Schema.String,
	keyName: Schema.String,
	operation: Schema.String,
	target: Schema.NullOr(Schema.String),
});
export type AuditEntry = typeof AuditEntry.Type;

export const BackupSchedule = Schema.Literals([
	"manual",
	"hourly",
	"every6h",
	"daily",
	"weekly",
]);
export type BackupSchedule = typeof BackupSchedule.Type;

export const BACKUP_SCHEDULE_LABELS: Record<BackupSchedule, string> = {
	manual: "Manual only",
	hourly: "Every hour",
	every6h: "Every 6 hours",
	daily: "Every day",
	weekly: "Every week",
};

export const S3Settings = Schema.Struct({
	s3Enabled: Schema.Boolean,
	s3Endpoint: Schema.String,
	s3Region: Schema.String,
	s3Bucket: Schema.String,
	s3AccessKeyId: Schema.String,
	s3SecretAccessKey: Schema.String,
	s3Prefix: Schema.String,
	s3Schedule: BackupSchedule,
	s3KeepLast: Schema.Number,
});
export type S3Settings = typeof S3Settings.Type;

export const DEFAULT_S3_SETTINGS: S3Settings = {
	s3Enabled: false,
	s3Endpoint: "",
	s3Region: "us-east-1",
	s3Bucket: "",
	s3AccessKeyId: "",
	s3SecretAccessKey: "",
	s3Prefix: "backups",
	s3Schedule: "manual",
	s3KeepLast: 10,
};

export const BackupListItem = Schema.Struct({
	key: Schema.String,
	size: Schema.Number,
	lastModified: Schema.String,
});
export type BackupListItem = typeof BackupListItem.Type;

export const BackupResult = Schema.Struct({
	key: Schema.String,
	size: Schema.Number,
	timestamp: Schema.String,
});
export type BackupResult = typeof BackupResult.Type;

export const ImportSummary = Schema.Struct({
	pagesCreated: Schema.Number,
	pagesUpdated: Schema.Number,
	databasesCreated: Schema.Number,
	databasesUpdated: Schema.Number,
});
export type ImportSummary = typeof ImportSummary.Type;

/** "my team!" → "my-team": what the slug field proposes from a name. */
export const slugify = (name: string): string =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "");
