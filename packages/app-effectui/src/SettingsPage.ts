import { Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AboutPanel } from "./AboutPanel.ts";
import { ApiKeysPanel } from "./ApiKeysPanel.ts";
import { MyWorkspaceDetails } from "./adminQueries.ts";
import { BackupsPanel } from "./BackupsPanel.ts";
import { failureLabel } from "./failure.ts";
import { MembersPanel } from "./MembersPanel.ts";
import { AppRoute } from "./routes.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const Tab = Schema.Literals(["members", "apiKeys", "backups", "about"]);
const TABS = [
	["members", "Members"],
	["apiKeys", "API keys"],
	["backups", "Backups"],
	["about", "About"],
] as const;

export const SettingsMessage = UiSchema.TaggedEnum({
	SelectedTab: { tab: Tab },
});

// `/settings/:slug`: the workspace's tabs. App gates the route to signed-in
// users; the slug is resolved through the user's own workspace list, so a slug
// they do not belong to is "not found", never a leak.
export const SettingsPageNoDeps = Html.component({
	name: "SettingsPage",
	props: Schema.Struct({
		slug: Schema.String,
		origin: Schema.String,
	}),
	model: Schema.Struct({ tab: Tab }),
	message: SettingsMessage,
	queries: { workspaces: { query: MyWorkspaceDetails, args: () => ({}) } },
	restore: false,
}).make({
	init: () => ({ tab: "members" }),
	update: { SelectedTab: ($, { tab }) => $.evolve({ tab }) },
	view: (h, model) =>
		AsyncResult.match(h.queries.workspaces, {
			onInitial: () => h.p.attr("aria-busy", "true").children("Loading…"),
			onFailure: (failure) => {
				const label = failureLabel("Could not load workspaces", failure);
				return h.p
					.class("auth-error")
					.attr("role", "alert")

					.attr("title", label)
					.attr("aria-label", label)
					.children("Could not load workspaces");
			},
			onSuccess: ({ value }) => {
				const workspace = value.find((w) => w.slug === h.props.slug);
				if (workspace === undefined)
					return h.main
						.class("admin-forbidden")
						.children(
							h.h2.children("Workspace not found"),
							h.p.children("You don't have access to this workspace."),
							h.a
								.class("auth-toggle no-underline")
								.attr("href", "/")
								.children("Go home"),
						);
				return h.div.class("admin-page").children(
					h.header.class("admin-header").children(
						h.div.class("admin-header-inner").children(
							h.div.class("admin-brand").children(
								h.svg
									.attrs({
										width: "18",
										height: "18",
										viewBox: "0 0 20 20",
										fill: "none",
										"aria-hidden": "true",
									})
									.children(
										...(
											[
												["2", "2", "0.9"],
												["11", "2", "0.5"],
												["2", "11", "0.5"],
												["11", "11", "0.25"],
											] as const
										).map(([x, y, opacity]) =>
											h.rect.attrs({
												x,
												y,
												width: "7",
												height: "7",
												rx: "2",
												fill: "currentColor",
												opacity,
											}),
										),
									),
								h.h1
									.class(
										"m-0 text-[length:inherit] [font-weight:inherit] tracking-[inherit] [font-family:inherit]",
									)
									.children(`${workspace.name} — Settings`),
							),
							kit
								.buttonLink(h, { variant: "secondary", size: "sm" })
								.attr(
									"href",
									AppRoute.print(
										AppRoute.Workspace({ params: { slug: workspace.slug } }),
									),
								)
								.children("← Back to workspace"),
						),
					),
					h.main.class("admin-content").children(
						h.div
							.class("flex gap-1 mb-5 border-b border-border")
							.attr("role", "tablist")
							.children(
								TABS.map(([tab, label]) =>
									kit
										.tab(h, { look: "settingsTab", on: model.tab === tab })
										.key(tab)
										.attr("role", "tab")
										.attr("aria-selected", model.tab === tab ? "true" : "false")
										.on("click", SettingsMessage.SelectedTab({ tab }))
										.children(label),
								),
							),
						model.tab === "members"
							? WorkspaceContext(h, {
									props: { workspace, origin: h.props.origin },
									view: () =>
										MembersPanel(h, { props: { workspaceId: workspace.id } }),
								})
							: model.tab === "apiKeys"
								? ApiKeysPanel(h, { props: { workspaceId: workspace.id } })
								: model.tab === "backups"
									? BackupsPanel(h, {})
									: AboutPanel(h, {}),
					),
				);
			},
		}),
});

export const SettingsPage = SettingsPageNoDeps.pipe(
	Component.provide(MyWorkspaceDetails.layer),
);
