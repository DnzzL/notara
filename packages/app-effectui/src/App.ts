import { Command, Component, Head, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AdminPage } from "./AdminPage.ts";
import { AgentsPage } from "./AgentsPage.ts";
import { ForgetUser, IdentifyUser } from "./AnalyticsIdentity.ts";
import { CurrentUser } from "./adminQueries.ts";
import { ConsentBanner } from "./ConsentBanner.ts";
import { SessionUser } from "./domain.ts";
import { ForgotPasswordPage } from "./ForgotPasswordPage.ts";
import { JoinPage } from "./JoinPage.ts";
import { LandingPage } from "./LandingPage.ts";
import { PrivacyPage, TermsPage } from "./Legal.ts";
import { LoginPage } from "./LoginPage.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { PublicPage } from "./PublicPage.ts";
import { ResetPasswordPage } from "./ResetPasswordPage.ts";
import { AppRoute } from "./routes.ts";
import { SessionProvider } from "./SessionProvider.ts";
import { SettingsPage } from "./SettingsPage.ts";
import { WorkspaceList, WorkspaceRoute } from "./Workspace.ts";
import { WorkspacesPage } from "./WorkspacesPage.ts";

export const AppMessage = UiSchema.TaggedEnum({
	ChangedRoute: { route: AppRoute },
	SucceededCheckSession: { user: Schema.NullOr(SessionUser) },
	SignedIn: {},
	StartedDemo: { slug: Schema.String },
	SignedOut: {},
});

// Network trouble while checking counts as signed out: the login page is the
// only useful place to land.
export class CheckSession extends Command.Service<CheckSession>()(
	"notara/CheckSession",
	{ success: AppMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return () =>
				api.session.pipe(
					Effect.orElseSucceed(() => null),
					Effect.map((user) => AppMessage.SucceededCheckSession({ user })),
				);
		}),
	);
}

/** Leaves the SPA for a server-rendered address (or a landing-page anchor). */
export class Leave extends Command.Service<Leave>()("notara/Leave", {
	args: { href: Schema.String },
}) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ href }) =>
			Effect.sync(() => window.location.replace(href)),
		),
	);
}

const redirectTo = (route: AppRoute) =>
	Router.replace(AppRoute, route).pipe(Command.asNoop);

/** Routes a visitor may open without a session. */
const isPublic = (route: AppRoute) =>
	AppRoute.match(route, {
		Home: () => true,
		Login: () => true,
		ForgotPassword: () => true,
		ResetPassword: () => true,
		Privacy: () => true,
		Terms: () => true,
		Agents: () => true,
		Pricing: () => true,
		Docs: () => true,
		Shared: () => true,
		Join: () => false,
		Workspaces: () => false,
		Settings: () => false,
		Workspace: () => false,
		Page: () => false,
		Admin: () => false,
		NotFound: () => true,
	});

const externalHref = (route: AppRoute) =>
	route._tag === "Pricing"
		? "/#pricing"
		: route._tag === "Docs"
			? "/api/docs"
			: null;

export const AppNoDeps = Html.component({
	name: "App",
	props: Schema.Struct({ route: AppRoute, origin: Schema.String }),
	model: Schema.Struct({
		route: AppRoute,
		session: Schema.Literals(["Unknown", "SignedOut", "SignedIn"]),
		// Signed in as a demo visitor: the landing page is still their pitch.
		demoVisitor: Schema.Boolean,
	}),
	message: AppMessage,
}).make({
	init: ($) => {
		const href = externalHref($.props.route);
		const start = $.set({
			route: $.props.route,
			session: "Unknown",
			demoVisitor: false,
		});
		return href === null
			? start.run(CheckSession.make())
			: start.run(Leave.make({ href }));
	},

	update: {
		ChangedRoute: ($, { route }) => {
			const href = externalHref(route);
			if (href !== null) return $.evolve({ route }).run(Leave.make({ href }));
			return $.model.session === "SignedOut" && !isPublic(route)
				? $.evolve({ route }).run(redirectTo(AppRoute.Login()))
				: $.evolve({ route });
		},

		SucceededCheckSession: ($, { user }) => {
			if (user === null) {
				const next = $.evolve({ session: "SignedOut" });
				// Signed out for good: the next anonymous visit is not this user's.
				const forgotten =
					$.model.session === "SignedIn" ? next.run(ForgetUser.make()) : next;
				return isPublic($.model.route)
					? forgotten
					: forgotten.run(redirectTo(AppRoute.Login()));
			}
			const identified = $.evolve({
				session: "SignedIn",
				demoVisitor: user.isAnonymous,
			}).run(
				IdentifyUser.make({ userId: user.id, emailDomain: user.emailDomain }),
			);
			// Like packages/app: a sign-in lands on the workspace list.
			return $.model.route._tag === "Login"
				? identified.run(redirectTo(AppRoute.Workspaces()))
				: identified;
		},

		// Sign in or sign up went through: ask the server, because a new account
		// that still has to confirm its email has no session yet.
		SignedIn: ($) =>
			$.model.session === "SignedIn" ? $.model : $.run(CheckSession.make()),

		// The demo opened an anonymous session: the visitor is signed in now.
		StartedDemo: ($, { slug }) =>
			$.evolve({ session: "SignedIn", demoVisitor: true }).run(
				redirectTo(AppRoute.Workspace({ params: { slug } })),
			),

		SignedOut: ($) =>
			$.evolve({ session: "SignedOut", demoVisitor: false })
				.run(ForgetUser.make())
				.run(redirectTo(AppRoute.Login())),
	},

	subscriptions: ({ model }) => [
		Router.subscription(AppRoute, model.route, (route) =>
			AppMessage.ChangedRoute({ route }),
		),
	],

	head: ({ model }) => [Head.title(`${model.route._tag} | Notara`)],

	view: (h, model) => {
		const loading = () => h.p.attr("aria-busy", "true").children("Loading…");
		const signedOutLogin = () =>
			LoginPage(h, { onEmit: { SignedIn: () => AppMessage.SignedIn() } });
		// Behind the gate: wait for the session, then the page or the login form.
		// The owner's closure is checked against the services App was inferred
		// to need, which leaves out the Router commands the pages issue (the
		// entry module provides them). Widened here, in one place.
		const gated = (page: () => unknown) =>
			model.session === "Unknown"
				? loading()
				: model.session === "SignedOut"
					? signedOutLogin()
					: SessionProvider(h, { props: {}, view: () => page() as never });
		// The switcher, import and members live in the workspace's sidebar.
		const workspace = (slug: string, pageId: string | null) =>
			WorkspaceRoute(h, {
				props: { slug, pageId, origin: h.props.origin },
				onEmit: { SignedOut: () => AppMessage.SignedOut() },
			});
		const page = AppRoute.match(model.route, {
			Home: () =>
				model.session === "Unknown"
					? loading()
					: model.session === "SignedOut" || model.demoVisitor
						? LandingPage(h, {
								onEmit: {
									StartedDemo: ({ slug }) => AppMessage.StartedDemo({ slug }),
								},
							})
						: WorkspaceList(h, {}),
			Login: () =>
				model.session === "SignedIn"
					? h.p.children("Redirecting…")
					: signedOutLogin(),
			ForgotPassword: () => ForgotPasswordPage(h, {}),
			ResetPassword: ({ search }) =>
				ResetPasswordPage(h, {
					props: search.token === undefined ? {} : { token: search.token },
				}),
			Privacy: () => PrivacyPage(h, {}),
			Terms: () => TermsPage(h, {}),
			Agents: () => AgentsPage(h, { props: { origin: h.props.origin } }),
			Pricing: () => h.p.children("Redirecting…"),
			Docs: () => h.p.children("Redirecting…"),
			Shared: ({ params }) => PublicPage(h, { props: { token: params.token } }),
			Join: ({ params }) =>
				gated(() =>
					JoinPage(h, { key: params.token, props: { token: params.token } }),
				),
			Workspaces: () => gated(() => WorkspacesPage(h, {})),
			Settings: ({ params }) =>
				gated(() =>
					SettingsPage(h, {
						props: { slug: params.slug, origin: h.props.origin },
					}),
				),
			Workspace: ({ params }) => gated(() => workspace(params.slug, null)),
			Page: ({ params }) => gated(() => workspace(params.slug, params.pageId)),
			Admin: () => gated(() => AdminPage(h, {})),
			NotFound: () => h.p.children("Not found"),
		});
		return h.div.children(page, ConsentBanner(h, {}));
	},
});

export const App = AppNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CheckSession.layer,
			Leave.layer,
			IdentifyUser.layer,
			ForgetUser.layer,
			CurrentUser.layer,
		),
	),
);
