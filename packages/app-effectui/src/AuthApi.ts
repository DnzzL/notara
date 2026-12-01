import { Context, Effect, Layer } from "effect";
import { AuthRefused, NotaraApiError } from "./NotaraApi.ts";

// The rest of Better Auth's HTTP surface the UI needs (sign-in itself lives in
// NotaraApi). Cookie session, nothing stored client side.
const post = (path: string, body: unknown, fallback: string) =>
	Effect.tryPromise({
		try: async () => {
			const res = await fetch(`/api/auth${path}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			});
			const json = (await res.json().catch(() => ({}))) as {
				message?: string;
				code?: string;
				url?: string;
			};
			if (!res.ok) throw new AuthRefused(json.message ?? fallback, json.code);
			return json;
		},
		catch: (e) =>
			new NotaraApiError({
				message: e instanceof Error ? e.message : String(e),
				...(e instanceof AuthRefused && e.code !== undefined
					? { code: e.code }
					: {}),
			}),
	});

export class AuthApi extends Context.Service<
	AuthApi,
	{
		readonly signUp: (input: {
			readonly name: string;
			readonly email: string;
			readonly password: string;
		}) => Effect.Effect<void, NotaraApiError>;
		readonly resendVerification: (
			email: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly requestPasswordReset: (
			email: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly resetPassword: (
			token: string,
			newPassword: string,
		) => Effect.Effect<void, NotaraApiError>;
		readonly signOut: Effect.Effect<void, NotaraApiError>;
		/** Starts the Google redirect; the page navigates away on success. */
		readonly signInWithGoogle: Effect.Effect<void, NotaraApiError>;
		/** The signed-in user's id, or null when signed out. */
		readonly currentUserId: Effect.Effect<string | null, NotaraApiError>;
	}
>()("notara/AuthApi") {
	static readonly layer = Layer.succeed(
		AuthApi,
		AuthApi.of({
			signUp: ({ name, email, password }) =>
				post(
					"/sign-up/email",
					{ name, email, password },
					"Registration failed",
				).pipe(Effect.asVoid),
			resendVerification: (email) =>
				post(
					"/send-verification-email",
					{ email, callbackURL: "/workspaces" },
					"Could not send the email",
				).pipe(Effect.asVoid),
			requestPasswordReset: (email) =>
				post(
					"/request-password-reset",
					{ email, redirectTo: "/reset-password" },
					"Request failed",
				).pipe(Effect.asVoid),
			resetPassword: (token, newPassword) =>
				post("/reset-password", { newPassword, token }, "Reset failed").pipe(
					Effect.asVoid,
				),
			signOut: post("/sign-out", {}, "Sign out failed").pipe(Effect.asVoid),
			signInWithGoogle: post(
				"/sign-in/social",
				{ provider: "google", callbackURL: "/workspaces" },
				"Google sign in failed",
			).pipe(
				Effect.flatMap(({ url }) =>
					url === undefined
						? Effect.fail(
								new NotaraApiError({ message: "Google sign in failed" }),
							)
						: Effect.sync(() => window.location.assign(url)),
				),
			),
			currentUserId: Effect.tryPromise({
				try: async () => {
					const res = await fetch("/api/auth/get-session");
					if (!res.ok) return null;
					const json = (await res.json()) as {
						user?: { id?: string };
					} | null;
					return json?.user?.id ?? null;
				},
				catch: (e) =>
					new NotaraApiError({
						message: e instanceof Error ? e.message : String(e),
					}),
			}),
		}),
	);
}
