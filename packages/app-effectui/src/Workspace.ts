import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { BacklinksPanel } from "./BacklinksPanel.ts";
import { BlockEditor } from "./BlockEditor.ts";
import { DemoBanner } from "./DemoBanner.ts";
import { PageDatabases } from "./dbQueries.ts";
import { childrenOf, PageSummary, Workspace } from "./domain.ts";
import { OnboardingTour } from "./OnboardingTour.ts";
import { PageHeader } from "./PageHeader.ts";
import { MyWorkspaces, PageBlocks, WorkspacePages } from "./queries.ts";
import { AppRoute } from "./routes.ts";
import { Sidebar } from "./Sidebar.ts";
import { rememberRecentPage } from "./shellQueries.ts";
import { Toaster, ToastProvider } from "./Toaster.ts";
import { WorkspaceBar } from "./WorkspaceBar.ts";

/** Feeds the search palette's Recent list, as opening a page does in the app. */
export class RememberPage extends Command.Service<RememberPage>()(
	"notara/RememberPage",
	{ args: { pageId: Schema.String } },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ pageId }) =>
			Effect.sync(() => rememberRecentPage(pageId)),
		),
	);
}

export const PageView = Html.component({
	name: "PageView",
	props: Schema.Struct({
		workspaceId: Schema.String,
		slug: Schema.String,
		page: PageSummary,
	}),
	model: Schema.Null,
	message: Schema.Never,
	queries: {
		blocks: {
			query: PageBlocks,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.page.id,
			}),
		},
		databases: {
			query: PageDatabases,
			args: ({ props }) => ({
				workspaceId: props.workspaceId,
				pageId: props.page.id,
			}),
		},
	},
})
	.make({
		init: ($) =>
			$.set(null).run(RememberPage.make({ pageId: $.props.page.id })),
		update: ($) => $.model,
		view: (h) =>
			h.main.class("main").children(
				PageHeader(h, {
					props: { workspaceId: h.props.workspaceId, page: h.props.page },
				}),
				AsyncResult.match(h.queries.blocks, {
					onInitial: () => h.p.attr("aria-busy", "true").children("Loading…"),
					onFailure: () =>
						h.p
							.class("auth-error")
							.attr("role", "alert")
							.children("Could not load this page"),
					onSuccess: ({ value }) => {
						const { workspaceId, page } = h.props;
						const databases = AsyncResult.isSuccess(h.queries.databases)
							? h.queries.databases.value
							: [];
						// `.editor`: the app's editor scope (list styles, tour target).
						return h.div.class("editor").children(
							BlockEditor(h, {
								props: {
									workspaceId,
									slug: h.props.slug,
									pageId: page.id,
									blocks: value,
									databases: databases.map((d) => ({ id: d.id, name: d.name })),
								},
							}),
						);
					},
				}),
				BacklinksPanel(h, {
					props: {
						workspaceId: h.props.workspaceId,
						pageId: h.props.page.id,
						slug: h.props.slug,
					},
				}),
			),
	})
	.pipe(
		Component.provide([
			PageBlocks.layer,
			PageDatabases.layer,
			RememberPage.layer,
		]),
	);

/** The workspace root opens its first page, as packages/app does on /:slug. */
const OpenFirstPage = Html.component({
	name: "OpenFirstPage",
	props: Schema.Struct({ slug: Schema.String, pageId: Schema.String }),
	model: Schema.Null,
	message: Schema.Never,
	restore: false,
}).make({
	init: ($) =>
		$.set(null).run(
			Router.replace(
				AppRoute,
				AppRoute.Page({
					params: { slug: $.props.slug, pageId: $.props.pageId },
				}),
			).pipe(Command.asNoop),
		),
	update: ($) => $.model,
	view: (h) => h.main.class("main"),
});

// ── Sidebar + page ───────────────────────────────────────────────────────────

const MenuIcon = <M>(h: Html.H<M>) =>
	h.svg
		.attrs({
			width: "18",
			height: "18",
			viewBox: "0 0 18 18",
			fill: "none",
			"aria-hidden": "true",
		})
		.children(
			...[4, 8, 12].map((y) =>
				h.rect.attrs({
					x: "2",
					y: String(y),
					width: "14",
					height: "2",
					rx: "1",
					fill: "currentColor",
				}),
			),
		);

export const WorkspaceMessage = UiSchema.TaggedEnum({
	SignedOutSidebar: {},
	ToggledSidebar: {},
	ClosedSidebar: {},
	RequestedTourSidebar: {},
	ClosedTour: {},
});

export const WorkspaceEvents = UiSchema.TaggedEnum({ SignedOut: {} });

export const WorkspaceShell = Html.component({
	name: "WorkspaceShell",
	props: Schema.Struct({
		workspace: Workspace,
		pageId: Schema.NullOr(Schema.String),
		origin: Schema.String,
	}),
	// The drawer is open for the page it was opened on: navigating closes it.
	model: Schema.Struct({
		sidebarOpen: Schema.Boolean,
		openedOn: Schema.NullOr(Schema.String),
		touring: Schema.Boolean,
	}),
	message: WorkspaceMessage,
	events: WorkspaceEvents,
	queries: {
		pages: {
			query: WorkspacePages,
			args: ({ props }) => ({ workspaceId: props.workspace.id }),
		},
	},
})
	.make({
		init: () => ({ sidebarOpen: false, openedOn: null, touring: false }),
		update: {
			RequestedTourSidebar: ($) =>
				$.evolve({ touring: true, sidebarOpen: false }),
			ClosedTour: ($) => $.evolve({ touring: false }),
			SignedOutSidebar: ($) => $.emit(WorkspaceEvents.SignedOut()),
			ToggledSidebar: ($) =>
				$.evolve({
					sidebarOpen: !(
						$.model.sidebarOpen && $.model.openedOn === $.props.pageId
					),
					openedOn: $.props.pageId,
				}),
			ClosedSidebar: ($) => $.evolve({ sidebarOpen: false }),
		},
		subscriptions: ({ model, props }) =>
			model.sidebarOpen && model.openedOn === props.pageId
				? [
						HtmlSubscription.shortcuts([
							{
								key: "Escape",
								message: WorkspaceMessage.ClosedSidebar(),
								whileTyping: true,
							},
						]),
					]
				: [],
		view: (h, model) => {
			const { workspace, pageId } = h.props;
			const sidebarOpen = model.sidebarOpen && model.openedOn === pageId;
			const currentPage = AsyncResult.isSuccess(h.queries.pages)
				? h.queries.pages.value.find((p) => p.id === pageId && !p.isDeleted)
				: undefined;
			return ToastProvider(h, {
				key: "toasts",
				props: {},
				view: () =>
					h.div.class("app").children(
						h.div
							.class(
								sidebarOpen
									? "sidebar-backdrop sidebar-backdrop--open"
									: "sidebar-backdrop",
							)
							.attr("aria-hidden", "true")
							.on("click", WorkspaceMessage.ClosedSidebar()),
						Sidebar(h, {
							props: {
								workspace,
								pageId,
								drawerOpen: sidebarOpen,
								origin: h.props.origin,
							},
							onEmit: {
								RequestedTour: () => WorkspaceMessage.RequestedTourSidebar(),
								SignedOut: () => WorkspaceMessage.SignedOutSidebar(),
							},
						}),
						h.div
							.style({
								display: "flex",
								flexDirection: "column",
								flex: "1 1 0%",
								minWidth: "0px",
							})
							.children(
								workspace.isDemo === true && DemoBanner(h, { key: "demo" }),
								h.div
									.class("mobile-topbar")
									.children(
										h.button
											.class("mobile-menu-btn")
											.attr("type", "button")
											.attr("aria-label", "Toggle sidebar")
											.on("click", WorkspaceMessage.ToggledSidebar())
											.children(MenuIcon(h)),
										h.span
											.class("mobile-topbar-title")
											.children(
												currentPage?.icon
													? h.span
															.attr("aria-hidden", "true")
															.children(currentPage.icon)
													: null,
												currentPage?.title || "Notara",
											),
									),
								AsyncResult.match(h.queries.pages, {
									onInitial: () => h.p.children(""),
									onFailure: () => h.p.children(""),
									onSuccess: ({ value }) => {
										if (pageId === null) {
											const first =
												childrenOf(value, null)[0] ??
												value.find((p) => !p.isDeleted);
											return first === undefined
												? h.main.class("main").children("Pick a page")
												: OpenFirstPage(h, {
														key: first.id,
														props: { slug: workspace.slug, pageId: first.id },
													});
										}
										const page = value.find(
											(p) => p.id === pageId && !p.isDeleted,
										);
										return page === undefined
											? h.main
													.class("main")
													.children(
														h.p
															.attr("role", "alert")
															.children("Page not found"),
													)
											: PageView(h, {
													key: page.id,
													props: {
														workspaceId: workspace.id,
														slug: workspace.slug,
														page,
													},
												});
									},
								}),
							),

						model.touring &&
							OnboardingTour(h, {
								onEmit: { Ended: () => WorkspaceMessage.ClosedTour() },
							}),
						// An open modal shows the toasts itself (appUi.modal).
						h.div
							.class("contents [body:has(dialog[open])_&]:hidden")
							.children(Toaster(h, { key: "toaster", props: {} })),
					),
			});
		},
	})
	.pipe(Component.provide(WorkspacePages.layer));

// ── Workspace lookup by slug (and the workspace list on Home) ────────────────

const RouteMessage = UiSchema.TaggedEnum({ SignedOut: {} });

export const WorkspaceRoute = Html.component({
	name: "WorkspaceRoute",
	props: Schema.Struct({
		slug: Schema.String,
		pageId: Schema.NullOr(Schema.String),
		origin: Schema.String,
	}),
	model: Schema.Null,
	message: RouteMessage,
	events: WorkspaceEvents,
	queries: { workspaces: { query: MyWorkspaces, args: () => ({}) } },
})
	.make({
		init: () => null,
		update: { SignedOut: ($) => $.emit(WorkspaceEvents.SignedOut()) },
		view: (h) => {
			// A way out when there is no workspace to show: the switcher (sign out,
			// new/join workspace) and a link to the list, as packages/app offers.
			const deadEnd = (message: string) =>
				h.div.children(
					WorkspaceBar(h, {
						key: "bar",
						props: { slug: h.props.slug, origin: h.props.origin },
						onEmit: {
							SignedOut: () => RouteMessage.SignedOut(),
							// No workspace here, so no trash to show.
							OpenedTrash: () => undefined,
						},
					}),
					h.main
						.class("workspaces-page")
						.children(
							h.p.class("auth-error").attr("role", "alert").children(message),
							h.a
								.class("auth-toggle")
								.attr("href", AppRoute.print(AppRoute.Workspaces()))
								.children("Go to your workspaces"),
						),
				);
			return AsyncResult.match(h.queries.workspaces, {
				onInitial: () => h.p.attr("aria-busy", "true").children("Loading…"),
				onFailure: () => deadEnd("Could not load workspaces"),
				onSuccess: ({ value }) => {
					const workspace = value.find((w) => w.slug === h.props.slug);
					return workspace === undefined
						? deadEnd("Workspace not found")
						: WorkspaceShell(h, {
								props: {
									workspace,
									pageId: h.props.pageId,
									origin: h.props.origin,
								},
								onEmit: { SignedOut: () => RouteMessage.SignedOut() },
							});
				},
			});
		},
	})
	.pipe(Component.provide(MyWorkspaces.layer));

export const WorkspaceList = Html.component({
	name: "WorkspaceList",
	model: Schema.Null,
	message: Schema.Never,
	queries: { workspaces: { query: MyWorkspaces, args: () => ({}) } },
})
	.make({
		init: () => null,
		update: ($) => $.model,
		view: (h) =>
			h.main.class("workspaces-page").children(
				h.h1.children("Your workspaces"),
				AsyncResult.match(h.queries.workspaces, {
					onInitial: () => h.p.attr("aria-busy", "true").children("Loading…"),
					onFailure: () =>
						h.p
							.class("auth-error")
							.attr("role", "alert")
							.children("Could not load workspaces"),
					onSuccess: ({ value }) =>
						h.ul.children(
							value.map((w) =>
								h.li
									.key(w.id)
									.children(
										h.a
											.attr(
												"href",
												AppRoute.print(
													AppRoute.Workspace({ params: { slug: w.slug } }),
												),
											)
											.children(w.name),
									),
							),
						),
				}),
			),
	})
	.pipe(Component.provide(MyWorkspaces.layer));
