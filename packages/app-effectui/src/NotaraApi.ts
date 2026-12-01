import { Context, Data, Effect, Layer, Schema, Semaphore } from "effect";
import { RestError, restCall } from "#rest-client";
import { api, setCurrentWorkspaceId } from "#rpc-client";
import { uploadFile } from "#uploader";
import {
	AdminData,
	BlockSummary,
	InstanceInfo,
	PageSummary,
	PublicPageData,
	SessionUser,
	Workspace,
} from "./domain.ts";

// The seam between Effect UI and the existing Notara client. Every failure is
// flattened to a string: that is all the views show.
export class NotaraApiError extends Data.TaggedError("NotaraApiError")<{
	readonly message: string;
	/** Better Auth's error code (e.g. EMAIL_NOT_VERIFIED), when it sent one. */
	readonly code?: string;
	/** HTTP status of a failed REST call. */
	readonly status?: number;
	/** What was thrown: the typed RPC error, a defect, or a schema issue. */
	readonly cause?: unknown;
}> {}

/** A refused auth call: the message to show, and Better Auth's code. */
export class AuthRefused extends Error {
	constructor(
		message: string,
		readonly code: string | undefined,
	) {
		super(message);
	}
}

const call = <A>(f: () => Promise<A>) =>
	Effect.tryPromise({
		try: f,
		catch: (e) =>
			e instanceof AuthRefused && e.code !== undefined
				? new NotaraApiError({ message: e.message, code: e.code, cause: e })
				: e instanceof RestError
					? new NotaraApiError({
							message: e.message,
							status: e.status,
							cause: e,
						})
					: new NotaraApiError({
							message: e instanceof Error ? e.message : String(e),
							cause: e,
						}),
	});

/**
 * Block writes go to the server one at a time, in the order they were issued:
 * an Enter then a Tab must create the block before nesting it, or the server
 * answers "not found" (packages/app's blockStore waits with afterCreate).
 */
const blockWrites = Semaphore.makeUnsafe(1);
const inOrder = Semaphore.withPermits(blockWrites, 1);

const decodeWorkspaces = Schema.decodeUnknownEffect(Schema.Array(Workspace));
const decodePages = Schema.decodeUnknownEffect(Schema.Array(PageSummary));
const decodeBlocks = Schema.decodeUnknownEffect(Schema.Array(BlockSummary));

const decodeSession = Schema.decodeUnknownEffect(SessionUser);
const decodeInstance = Schema.decodeUnknownEffect(InstanceInfo);
const decodePublicPage = Schema.decodeUnknownEffect(PublicPageData);
const decodeAdmin = Schema.decodeUnknownEffect(AdminData);

const invalid = (e: Schema.SchemaError) =>
	new NotaraApiError({ message: `invalid response: ${e.message}`, cause: e });

export class NotaraApi extends Context.Service<
	NotaraApi,
	{
		/** The signed-in user, or null. Cookie session, nothing stored client side. */
		readonly session: Effect.Effect<SessionUser | null, NotaraApiError>;
		/** Public, no session: version, licence, source URL, demo flag. */
		readonly instanceInfo: Effect.Effect<InstanceInfo, NotaraApiError>;
		/** The shared page behind a link. */
		readonly publicPage: (
			token: string,
		) => Effect.Effect<PublicPageData, NotaraApiError>;
		/** The server's /llms.txt. */
		readonly llmsTxt: Effect.Effect<string, NotaraApiError>;
		/** Opens a temporary demo workspace, signing in anonymously if needed. */
		readonly startDemo: Effect.Effect<{ slug: string }, NotaraApiError>;
		/** Fails with status 403 for a non-admin. */
		readonly adminData: Effect.Effect<AdminData, NotaraApiError>;
		readonly deleteUser: (id: string) => Effect.Effect<void, NotaraApiError>;
		readonly signIn: (
			email: string,
			password: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly workspaces: Effect.Effect<
			ReadonlyArray<Workspace>,
			NotaraApiError
		>;
		readonly pages: (
			workspaceId: string,
		) => Effect.Effect<ReadonlyArray<PageSummary>, NotaraApiError>;
		readonly blocks: (
			workspaceId: string,
			pageId: string,
		) => Effect.Effect<ReadonlyArray<BlockSummary>, NotaraApiError>;
		readonly updateBlock: (
			id: string,
			content: string,
			type?: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly createBlock: (block: {
			readonly id: string;
			readonly pageId: string;
			readonly type: string;
			readonly content: string;
			readonly index: number;
			readonly parentId: string | null;
		}) => Effect.Effect<void, NotaraApiError>;
		readonly deleteBlock: (id: string) => Effect.Effect<void, NotaraApiError>;
		/** Nest under the previous sibling, or lift out. The page's blocks after. */
		readonly reparentBlock: (
			id: string,
			direction: "in" | "out",
		) => Effect.Effect<ReadonlyArray<BlockSummary>, NotaraApiError>;
		/** Move a block and its subtree. The page's blocks after. */
		readonly moveBlock: (
			id: string,
			targetId: string,
			position: "before" | "after",
		) => Effect.Effect<ReadonlyArray<BlockSummary>, NotaraApiError>;
		/** The server makes an image/pdf/file block at the end of the page. */
		readonly uploadFile: (
			pageId: string,
			file: File,
		) => Effect.Effect<void, NotaraApiError>;
	}
>()("notara/NotaraApi") {
	static readonly layer = Layer.succeed(
		NotaraApi,
		NotaraApi.of({
			session: call(async () => {
				const res = await fetch("/api/auth/get-session");
				if (!res.ok) return null;
				const body = (await res.json()) as {
					user?: { id: string; email?: string; isAnonymous?: boolean };
				} | null;
				return body?.user === undefined
					? null
					: {
							id: body.user.id,
							emailDomain: body.user.email?.split("@")[1] ?? null,
							isAnonymous: body.user.isAnonymous === true,
						};
			}).pipe(
				Effect.flatMap((v) =>
					v === null
						? Effect.succeed(null)
						: decodeSession(v).pipe(Effect.mapError(invalid)),
				),
			),
			instanceInfo: call(() => restCall("/api/public-config")).pipe(
				Effect.flatMap((v) => decodeInstance(v).pipe(Effect.mapError(invalid))),
			),
			publicPage: (token) =>
				call(() =>
					restCall(`/api/public/pages/${encodeURIComponent(token)}`),
				).pipe(
					Effect.flatMap((v) =>
						decodePublicPage(v).pipe(Effect.mapError(invalid)),
					),
				),
			llmsTxt: call(async () => {
				const res = await fetch("/llms.txt");
				if (!res.ok) throw new Error(res.statusText);
				return await res.text();
			}),
			startDemo: call(async () => {
				try {
					return await api.startDemo();
				} catch {
					// Not signed in (or already anonymous, which better-auth refuses a
					// second time): sign in anonymously, then retry once.
					await fetch("/api/auth/sign-in/anonymous", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: "{}",
					}).catch(() => undefined);
					return await api.startDemo();
				}
			}),
			adminData: call(async () => {
				const [users, workspaces] = await Promise.all([
					restCall("/api/admin/users"),
					restCall("/api/admin/workspaces"),
				]);
				return { users, workspaces };
			}).pipe(
				Effect.flatMap((v) => decodeAdmin(v).pipe(Effect.mapError(invalid))),
			),
			deleteUser: (id) =>
				call(() =>
					restCall(`/api/admin/users/${encodeURIComponent(id)}`, {
						method: "DELETE",
					}),
				).pipe(Effect.asVoid),
			signIn: (email, password) =>
				call(async () => {
					const res = await fetch("/api/auth/sign-in/email", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ email, password }),
					});
					if (!res.ok) {
						const body = (await res.json().catch(() => ({}))) as {
							message?: string;
							code?: string;
						};
						throw new AuthRefused(body.message ?? "Sign in failed", body.code);
					}
				}),
			workspaces: call(() => api.getMyWorkspaces()).pipe(
				Effect.flatMap((v) =>
					decodeWorkspaces(v).pipe(Effect.mapError(invalid)),
				),
			),
			pages: (workspaceId) =>
				call(async () => {
					setCurrentWorkspaceId(workspaceId);
					return await api.listPages();
				}).pipe(
					Effect.flatMap((v) => decodePages(v).pipe(Effect.mapError(invalid))),
				),
			blocks: (workspaceId, pageId) =>
				call(async () => {
					setCurrentWorkspaceId(workspaceId);
					return await api.listBlocks({ pageId });
				}).pipe(
					Effect.flatMap((v) => decodeBlocks(v).pipe(Effect.mapError(invalid))),
				),
			updateBlock: (id, content, type) =>
				call(async () => {
					await api.updateBlock(
						type === undefined ? { id, content } : { id, content, type },
					);
				}).pipe(inOrder),
			createBlock: (block) =>
				call(async () => void (await api.createBlock(block))).pipe(inOrder),
			deleteBlock: (id) => call(() => api.deleteBlock({ id })).pipe(inOrder),
			reparentBlock: (id, direction) =>
				call(() => api.reparentBlock({ id, direction })).pipe(
					inOrder,
					Effect.flatMap((v) => decodeBlocks(v).pipe(Effect.mapError(invalid))),
				),
			moveBlock: (id, targetId, position) =>
				call(() => api.moveBlock({ id, targetId, position })).pipe(
					inOrder,
					Effect.flatMap((v) => decodeBlocks(v).pipe(Effect.mapError(invalid))),
				),
			uploadFile: (pageId, file) =>
				call(async () => void (await uploadFile(pageId, file))),
		}),
	);
}
