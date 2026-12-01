import { Route } from "@effect/ui";
import { Schema } from "effect";

export const AppRoute = Route.union({
	Home: Route.make("/"),
	Login: Route.make("/login"),
	ForgotPassword: Route.make("/forgot-password"),
	// The reset link carries the token in the query string; a missing one is
	// shown as an invalid link, not as a 404.
	ResetPassword: Route.make("/reset-password", {
		search: { token: Schema.optional(Schema.String) },
	}),
	Join: Route.make("/join/:token", { params: { token: Schema.String } }),
	Workspaces: Route.make("/workspaces"),
	Settings: Route.make("/settings/:slug", { params: { slug: Schema.String } }),
	Workspace: Route.make("/w/:slug", { params: { slug: Schema.String } }),
	Page: Route.make("/w/:slug/p/:pageId", {
		params: { slug: Schema.String, pageId: Schema.String },
	}),
	Privacy: Route.make("/privacy"),
	Terms: Route.make("/terms"),
	Agents: Route.make("/agents"),
	// Both leave the app: /pricing is a section of the landing page, /docs is the
	// server's OpenAPI viewer.
	Pricing: Route.make("/pricing"),
	Docs: Route.make("/docs"),
	// A shared page: no session needed, so it is never behind the login gate.
	Shared: Route.make("/p/:token", { params: { token: Schema.String } }),
	Admin: Route.make("/admin"),
	NotFound: Route.make("/*"),
});
export type AppRoute = typeof AppRoute.Type;
