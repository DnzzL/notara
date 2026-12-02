import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema, type View } from "effect/ui";
import { Html } from "effect/ui/html";
import { capture } from "./analytics.ts";
import { NotaraApi } from "./NotaraApi.ts";
import { Instance } from "./queries.ts";
import * as kit from "./ui/index.ts";

// Public repository. Notara is free software (AGPL-3.0-or-later): free to
// self-host, no purchase step.
const REPO_URL = "https://github.com/dnzzl/notara";

const features = [
	{
		title: "Block editor",
		desc: "Paragraphs, headings, todos, code, tables, toggles and more — everything you need to write clearly.",
	},
	{
		title: "Inline databases",
		desc: "Table and board views live right inside your pages. Filter, sort, relate — no extra app required.",
	},
	{
		title: "You own it",
		desc: "All data lives in a single SQLite file on your server. The source ships with your license — modify, export, walk away. No vendor lock-in, ever.",
	},
	{
		title: "Work with your team",
		desc: "Invite teammates, see who's on the page, and edit alongside them without stepping on each other's work.",
	},
	{
		title: "Import from Notion",
		desc: "Bring your existing notes and databases in one click. Export back out anytime.",
	},
	{
		title: "S3 backups",
		desc: "Optional encrypted backups to any S3-compatible bucket. Scheduled or manual.",
	},
	{
		title: "Trash & restore",
		desc: "Deleted something by mistake? Everything goes to the trash first — restore in a click, or let it purge after your retention window.",
	},
	{
		title: "Desktop app",
		desc: "Native Electron app for macOS. Lives in your dock, works offline, syncs to your server. Web client also included — pick the interface you prefer.",
	},
	{
		title: "Open REST API",
		desc: "Full HTTP API with scoped read/write API keys. Automate from scripts, CI, or any client. OpenAPI spec included.",
		docsHref: "/api/docs",
	},
	{
		title: "Command-line client",
		desc: "Drive Notara from your terminal with the scriptable notara CLI — pipe JSON straight into your tools.",
	},
];

const planFeatures = [
	"Full source · public GitHub repo",
	"Unlimited workspaces & members",
	"Commercial & internal use",
	"Modify and redistribute",
	"No licence key, no paid tier",
];

const Location = Schema.Literals(["hero", "pricing"]);

export const LandingMessage = UiSchema.TaggedEnum({
	ClickedGetSource: { location: Location },
	ClickedTryDemo: {},
	SucceededStartDemo: { slug: Schema.String },
	FailedStartDemo: { error: Schema.String },
});

export const LandingEvents = UiSchema.TaggedEnum({
	StartedDemo: { slug: Schema.String },
});

/** Product analytics event; a no-op until the visitor accepted consent. */
export class CaptureEvent extends Command.Service<CaptureEvent>()(
	"notara/CaptureEvent",
	{ args: { event: Schema.String, location: Schema.NullOr(Location) } },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ event, location }) =>
			Effect.sync(() =>
				capture(event, location === null ? undefined : { location }),
			),
		),
	);
}

export class StartDemo extends Command.Service<StartDemo>()(
	"notara/StartDemo",
	{ success: LandingMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* NotaraApi;
			return () =>
				api.startDemo.pipe(
					Effect.match({
						onSuccess: ({ slug }) =>
							LandingMessage.SucceededStartDemo({ slug }),
						onFailure: (e) =>
							LandingMessage.FailedStartDemo({
								error: e.message || "Please try again in a moment.",
							}),
					}),
				);
		}),
	);
}

const kicker = <M, const C extends View.Children<M>>(h: Html.H<M>, ...c: C) =>
	h.span.class("lp-kicker").children(...c);

export const LandingPageNoDeps = Html.component({
	name: "LandingPage",
	model: Schema.Struct({
		startingDemo: Schema.Boolean,
		error: Schema.NullOr(Schema.String),
	}),
	message: LandingMessage,
	events: LandingEvents,
	queries: { instance: { query: Instance, args: () => ({}) } },
	restore: false,
}).make({
	init: () => ({ startingDemo: false, error: null }),
	update: {
		ClickedGetSource: ($, { location }) =>
			$.model.startingDemo
				? $.model
				: $.evolve({}).run(
						CaptureEvent.make({ event: "get_source_clicked", location }),
					),
		ClickedTryDemo: ($) =>
			$.model.startingDemo
				? $.model
				: $.evolve({ startingDemo: true, error: null }).run(StartDemo.make()),
		SucceededStartDemo: ($, { slug }) =>
			$.emit(LandingEvents.StartedDemo({ slug })),
		FailedStartDemo: ($, { error }) => $.evolve({ startingDemo: false, error }),
	},
	view: (h, model) => {
		// The server decides at runtime, so one published image serves demo and
		// non-demo instances. An unreachable server still renders the page.
		const demoMode = AsyncResult.match(h.queries.instance, {
			onInitial: () => false,
			onFailure: () => false,
			onSuccess: ({ value }) => value.demoMode === true,
		});
		const sourceLink = (
			location: "hero" | "pricing",
			cls: string,
			label: string,
		) =>
			h.a
				.class(cls)
				.attr("href", REPO_URL)
				.attr("target", "_blank")
				.attr("rel", "noopener noreferrer")
				.on("click", LandingMessage.ClickedGetSource({ location }))
				.children(label);
		const delay = (s: string) => ({ animationDelay: s });
		return h.div.class("landing").children(
			h.div.class("lp-gridlines").attr("aria-hidden", "true"),
			// Nav
			h.nav.class("landing-nav").children(
				h.div.class("lp-wrap landing-nav-inner").children(
					h.div.class("landing-brand").children(
						h.div.class("auth-brand-icon").children(
							h.svg
								.attrs({
									width: "20",
									height: "20",
									viewBox: "0 0 20 20",
									fill: "none",
									"aria-hidden": "true",
								})
								.children(
									h.rect.attrs({
										x: "2",
										y: "2",
										width: "7",
										height: "7",
										fill: "currentColor",
									}),
									h.rect.attrs({
										x: "11",
										y: "2",
										width: "7",
										height: "7",
										fill: "#2B4DFF",
									}),
									h.rect.attrs({
										x: "2",
										y: "11",
										width: "7",
										height: "7",
										fill: "currentColor",
									}),
									h.rect.attrs({
										x: "11",
										y: "11",
										width: "7",
										height: "7",
										fill: "currentColor",
									}),
								),
						),
						h.span.class("landing-brand-name").children("NOTARA"),
					),
					h.div
						.class("landing-nav-links")
						.children(
							h.a
								.attr("href", "#features")
								.class("landing-nav-link")
								.children("Features"),
							h.a
								.attr("href", "#why")
								.class("landing-nav-link")
								.children("Why"),
							h.a
								.attr("href", "#pricing")
								.class("landing-nav-link")
								.children("License"),
							h.a
								.attr("href", "/login")
								.class("landing-nav-cta")
								.children("Sign in →"),
							sourceLink("hero", "landing-nav-buy", "GitHub ↗"),
						),
				),
			),
			// Hero
			h.header.class("landing-hero").children(
				h.div.class("lp-wrap").children(
					h.div
						.class("lp-hero-tag lp-reveal")
						.style(delay(".05s"))
						.children(
							h.span.class("sq"),
							kicker(
								h,
								"Open source · ",
								h.b.children("Free to self-host"),
								" · ",
								h.span.class("lp-badge").children("AGPL-3.0"),
							),
						),
					h.h1
						.class("landing-headline lp-reveal")
						.style(delay(".12s"))
						.children(
							"The notes app",
							h.br,
							"you ",
							h.span.class("out").children("actually"),
							" ",
							h.span.class("blue").children("own."),
						),
					h.div.class("lp-hero-lower").children(
						h.div.class("lp-hero-text").children(
							h.p
								.class("lp-reveal")
								.style(delay(".24s"))
								.children(
									"A Notion you own, with few features done well. Block editor, inline databases, real-time collaboration — all backed by a single SQLite file on your own server. One command to self-host, and your pages, databases and records open to scripts and agents.",
								),
							h.div
								.class("landing-hero-ctas lp-reveal")
								.style(delay(".34s"))
								.children(
									sourceLink("hero", "landing-cta-primary", "Get the source →"),
									demoMode &&
										kit
											.button(h, { look: "landingSecondary" })
											.attr("disabled", model.startingDemo ? "" : undefined)
											.on("click", LandingMessage.ClickedTryDemo())
											.children(
												model.startingDemo
													? "Starting demo…"
													: "Try the live demo →",
											),
									h.a
										.attr("href", "#features")
										.class("landing-cta-secondary")
										.children("See the app →"),
								),
							model.error !== null &&
								h.p
									.class("auth-error")
									.attr("role", "alert")
									.children(`Could not start the demo: ${model.error}`),
						),
						h.div
							.class("lp-hero-visual lp-reveal")
							.style(delay(".24s"))
							.children(
								h.video
									.attr("src", "/notara-hero.mp4")
									.attr("poster", "/notara-hero-poster.jpg")
									.attr("autoplay", "")
									.attr("loop", "")
									.attr("muted", "")
									.attr("playsinline", ""),
							),
					),
				),
			),
			// Specs
			h.section.class("lp-specs").children(
				h.div.class("lp-wrap lp-specs-in").children(
					...(
						[
							["1", "×", "SQLite file · your data"],
							["0", "/mo", "Subscriptions, forever"],
							["∞", "", "Workspaces & members"],
							["100", "%", "Open source · AGPL-3.0"],
						] as const
					).map(([num, unit, label]) =>
						h.div
							.key(label)
							.class("lp-spec")
							.children(
								h.div
									.class("num")
									.children(
										num,
										unit !== "" && h.span.class("u").children(unit),
									),
								h.div.class("lbl").children(label),
							),
					),
				),
			),
			// Pillars
			h.section.class("lp-pillars").children(
				h.div.class("lp-wrap").children(
					h.h2
						.class("lp-pillars-title")
						.children("Small on purpose. Quick to run. Open to your agents."),
					h.div.class("lp-pillars-grid").children(
						h.div
							.class("lp-pillar")
							.children(
								kicker(h, h.b.children("01"), " · Minimalist"),
								h.h3.children(
									"A Notion you own: block editor, inline databases, real-time collaboration, few features done well.",
								),
								h.p.children(
									"Block editor, inline databases, real-time collaboration, and little else. One person can keep all of it working, so it stays fast and readable. Everything you write lives in one SQLite file.",
								),
							),
						h.div.class("lp-pillar").children(
							kicker(h, h.b.children("02"), " · Self-host in one command"),
							h.h3.children(
								h.code.children("docker compose -f compose.https.yml up -d"),
								" gives you HTTPS and one SQLite file.",
							),
							h.pre.class("lp-code").children(
								h.code.children(`git clone https://github.com/dnzzl/notara
cd notara && cp .env.example .env
docker compose -f compose.https.yml up -d`),
							),
							h.p.children(
								"Set ",
								h.code.children("DOMAIN"),
								" and ",
								h.code.children("BETTER_AUTH_SECRET"),
								" in ",
								h.code.children(".env"),
								". Free, AGPL-3.0-or-later, no licence key. Your data stays in the ",
								h.code.children("notara-data"),
								" volume. Prefer plain Docker, Podman or Fly.io? ",
								h.a
									.attr("href", `${REPO_URL}#other-ways-to-install`)
									.children("Other ways to install"),
								".",
							),
						),
						h.div.class("lp-pillar").children(
							kicker(h, h.b.children("03"), " · Agent-ready"),
							h.h3.children(
								"The notara CLI, a REST API (OpenAPI) and an MCP server, with scoped read/write API keys.",
							),
							h.pre.class("lp-code").children(
								h.code.children(`claude mcp add --transport http notara \\
  https://notes.example.com/mcp \\
  --header "Authorization: Bearer ntr_…"`),
							),
							h.p.children(
								"The ",
								h.code.children("notara"),
								" CLI, the REST API (OpenAPI) and an MCP server at ",
								h.code.children("/mcp"),
								" run the same operations, one MCP tool each. A read or write API key decides what a client may do: a read key only sees the read tools. ",
								h.a.attr("href", "/agents").children("Set up your agent"),
								" · ",
								h.a.attr("href", "/llms.txt").children("llms.txt"),
								".",
							),
						),
					),
				),
			),
			// Object
			h.section
				.class("lp-object")
				.children(
					h.div
						.class("lp-wrap lp-object-in")
						.children(
							h.div
								.class("lp-object-txt")
								.children(
									kicker(h, h.b.children("01"), " · The premise"),
									h.h2.children(
										"One file. On your disk. No vendors in the middle.",
									),
									h.p.children(
										"Everything you write lives in a single SQLite file on a server you control. The source is public — read it, modify it, export your data, walk away. There is nothing to be locked into.",
									),
								),
							h.div
								.class("lp-object-file")
								.children(
									h.div
										.class("lp-file-top")
										.children(
											h.i,
											h.i,
											h.i,
											h.span.class("p").children("~/notara.sqlite"),
										),
									h.div
										.class("lp-file-body")
										.children(
											h.div
												.class("lp-frow title")
												.children(
													h.span.class("n").children("01"),
													h.span.children("Getting started"),
												),
											h.div
												.class("lp-frow")
												.children(
													h.span.class("n").children("02"),
													h.span.children(
														"Everything lives in one SQLite file.",
													),
												),
											h.div
												.class("lp-frow")
												.children(
													h.span.class("n").children("03"),
													h.span.class("lp-chk on"),
													h.span
														.class("lp-done")
														.children("Import your Notion export"),
												),
											h.div
												.class("lp-frow")
												.children(
													h.span.class("n").children("04"),
													h.span.class("lp-chk"),
													h.span.children("Create your first workspace"),
												),
											h.div
												.class("lp-frow")
												.children(
													h.span.class("n").children("05"),
													h.span.class("lp-chk"),
													h.span.children("Invite the team"),
												),
										),
									h.div
										.class("lp-file-foot")
										.children(
											h.span.children("1 file · 0 vendors"),
											h.span.children("yours, on disk"),
										),
								),
						),
				),
			// Ticker
			h.div
				.class("lp-strip")
				.children(
					h.div
						.class("lp-strip-in")
						.children(
							h.span.children(
								"FAIR-SOURCE / FREE TO SELF-HOST / SELF-HOSTED / NO SUBSCRIPTION / NO CLOUD LOCK-IN / OPEN REST API / CLI INCLUDED / ",
							),
							h.span
								.attr("aria-hidden", "true")
								.children(
									"FAIR-SOURCE / FREE TO SELF-HOST / SELF-HOSTED / NO SUBSCRIPTION / NO CLOUD LOCK-IN / OPEN REST API / CLI INCLUDED / ",
								),
						),
				),
			// Features
			h.section
				.id("features")
				.class("landing-features")
				.children(
					h.div.class("lp-wrap").children(
						h.div
							.class("lp-feat-head")
							.children(
								h.h2
									.class("landing-section-title")
									.children("Everything you need", h.br, "Nothing you don't"),
								kicker(h, "Index · 01—10"),
							),
						...features.map((f, i) =>
							h.div
								.key(f.title)
								.class("lp-feat-row")
								.children(
									h.span
										.class("idx")
										.children(h.b.children(String(i + 1).padStart(2, "0"))),
									h.h3.children(f.title),
									h.p.children(
										f.desc,
										"docsHref" in f && [
											" ",
											h.a.attr("href", f.docsHref).children("View docs →"),
										],
									),
								),
						),
					),
				),
			// For developers
			h.section
				.class("landing-dev")
				.children(
					h.div
						.class("lp-wrap landing-dev-in")
						.children(
							kicker(h, h.b.children("02"), " · For developers"),
							h.h2.children(
								"Automate everything.",
								h.br,
								"Your tools — your way.",
							),
							h.div
								.class("lp-dev-examples")
								.children(
									h.div
										.class("lp-dev-ex")
										.children(
											h.div
												.class("lp-dev-cmd")
												.children("notara pages list --json | jq '.title'"),
											h.div
												.class("lp-dev-desc")
												.children("Pipe your entire wiki into any script"),
										),
									h.div
										.class("lp-dev-ex")
										.children(
											h.div
												.class("lp-dev-cmd")
												.children(
													"curl $HOST/api/v1/workspaces/$WS/pages \\",
													h.br,
													'  -H "Authorization: Bearer $KEY"',
												),
											h.div
												.class("lp-dev-desc")
												.children(
													"Read and write from CI/CD, scripts, or bots",
												),
										),
									h.div
										.class("lp-dev-ex")
										.children(
											h.div
												.class("lp-dev-cmd")
												.children(
													h.span
														.class("lp-dev-openapi")
														.children("openapi.json"),
													" · ",
													h.span.class("lp-dev-openapi").children("/mcp"),
												),
											h.div
												.class("lp-dev-desc")
												.children(
													"Full REST API and MCP server — read, write, search, manage. Read or write API keys.",
												),
										),
									h.div
										.class("lp-dev-ex")
										.children(
											h.div
												.class("lp-dev-cmd")
												.children(
													h.a
														.attr("href", "https://jsr.io/@notara/cli")
														.attr("target", "_blank")
														.attr("rel", "noopener noreferrer")
														.class("lp-dev-jsr")
														.children("@notara/cli"),
													" on JSR",
												),
											h.div
												.class("lp-dev-desc")
												.children(
													"Install via ",
													h.code.children("npx jsr add @notara/cli"),
													" — pipe JSON, automate, script.",
												),
										),
								),
							h.a
								.attr("href", "/api/docs")
								.class("landing-dev-link")
								.children("Browse the API docs →"),
						),
				),
			// Why AGPL
			h.section
				.id("why")
				.class("landing-why")
				.children(
					h.div
						.class("lp-wrap lp-why-in")
						.children(
							kicker(h, h.b.children("03"), " · A note from the developer"),
							h.h2.children("Why AGPL, not just MIT?"),
							h.p
								.class("landing-why-body")
								.children(
									"Honest framing: Notara is free software, and everything you'd want from that is yours — run it, read it, modify it, redistribute it, use it commercially, export your data and walk away any time. The AGPL asks one thing back: if you improve Notara and let other people use your version, over a network or otherwise, those people get your source too. That's the deal that keeps a one-person project from being strip-mined into a closed product, and it costs an honest self-hoster nothing.",
								),
							h.p
								.class("landing-why-signoff")
								.children(
									"— Thomas Legrand, sole developer · ",
									h.a
										.attr("href", "https://thomas.legrand.sh")
										.attr("target", "_blank")
										.attr("rel", "noopener noreferrer")
										.children("thomas.legrand.sh"),
									" · ",
									h.a
										.attr("href", "https://github.com/dnzzl")
										.attr("target", "_blank")
										.attr("rel", "noopener noreferrer")
										.children("@dnzzl"),
								),
						),
				),
			// Pricing
			h.section
				.id("pricing")
				.class("landing-pricing")
				.children(
					h.div
						.class("lp-wrap")
						.children(
							h.div
								.class("lp-price-head")
								.children(
									kicker(h, h.b.children("04"), " · Free & open source"),
									h.h2.children("No tiers.", h.br, "No price."),
									h.p
										.class("sub")
										.children(
											"Notara is free software under the AGPL-3.0-or-later licence — clone it, run it, own it. No tier is held back, and there is nothing to upgrade to.",
										),
								),
							h.div
								.class("lp-sheet")
								.children(
									h.div
										.class("lp-sheet-left")
										.children(
											h.span.class("tag").children("Notara · self-host"),
											h.h3.children("What you get"),
											...planFeatures.map((f) =>
												h.div
													.key(f)
													.class("lp-sline")
													.children(f, h.span.class("c").children("INCL")),
											),
										),
									h.div
										.class("lp-sheet-right")
										.children(
											h.span.class("badge").children("Open source · AGPL-3.0"),
											h.div.class("amt").children("€0"),
											h.div.class("once").children("free · self-hosted"),
											sourceLink("pricing", "buy", "Clone & self-host →"),
											h.div
												.class("fine")
												.children(
													"AGPL-3.0-OR-LATER · PUBLIC REPO · NO PAID TIER",
												),
										),
								),
						),
				),
			// Footer
			h.footer
				.class("landing-footer")
				.children(
					h.div
						.class("lp-wrap landing-footer-inner")
						.children(
							h.span.children(
								"© 2026 Notara · built by ",
								h.a
									.attr("href", "https://thomas.legrand.sh")
									.attr("target", "_blank")
									.attr("rel", "noopener noreferrer")
									.children("Thomas Legrand"),
							),
							h.div
								.class("landing-footer-links")
								.children(
									h.a.attr("href", "/api/docs").children("API"),
									h.a.attr("href", "/privacy").children("Privacy"),
									h.a.attr("href", "/terms").children("Terms"),
									h.a.attr("href", "/login").children("Sign in"),
								),
						),
				),
		);
	},
});

export const LandingPage = LandingPageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(Instance.layer, CaptureEvent.layer, StartDemo.layer),
	),
);
