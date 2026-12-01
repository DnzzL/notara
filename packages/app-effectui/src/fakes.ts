import { Effect, Layer } from "effect";
import { AdminApi } from "./AdminApi.ts";
import { AuthApi } from "./AuthApi.ts";
import type { WorkspaceDetails } from "./adminDomain.ts";

// In-memory stand-ins for the two network seams, for whole-app (Play) tests.
// Anything a test does not use dies loudly instead of answering something.
const unused = (name: string) => () => Effect.die(`fake ${name} not stubbed`);

export const FakeAuthApi = (userId: string | null = "u1") =>
	Layer.succeed(
		AuthApi,
		AuthApi.of({
			signUp: unused("signUp"),
			resendVerification: unused("resendVerification"),
			requestPasswordReset: unused("requestPasswordReset"),
			resetPassword: unused("resetPassword"),
			signOut: Effect.void,
			signInWithGoogle: Effect.void,
			currentUserId: Effect.succeed(userId),
		}),
	);

export const FakeAdminApi = (
	workspaces: ReadonlyArray<WorkspaceDetails>,
	overrides: Partial<(typeof AdminApi)["Service"]> = {},
) =>
	Layer.succeed(
		AdminApi,
		AdminApi.of({
			workspaces: Effect.succeed(workspaces),
			createWorkspace: unused("createWorkspace"),
			joinWorkspace: unused("joinWorkspace"),
			members: () => Effect.succeed([]),
			removeMember: unused("removeMember"),
			inviteByEmail: unused("inviteByEmail"),
			regenerateInviteLink: unused("regenerateInviteLink"),
			apiKeys: () => Effect.succeed([]),
			createApiKey: unused("createApiKey"),
			revokeApiKey: unused("revokeApiKey"),
			auditLog: () => Effect.succeed([]),
			backupSettings: Effect.die("fake backupSettings not stubbed"),
			saveBackupSettings: unused("saveBackupSettings"),
			backups: Effect.succeed([]),
			triggerBackup: Effect.die("fake triggerBackup not stubbed"),
			restoreBackup: unused("restoreBackup"),
			serverIsUp: Effect.succeed(true),
			importNotion: unused("importNotion"),
			...overrides,
		}),
	);
