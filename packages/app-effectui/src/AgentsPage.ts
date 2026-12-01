import { Component } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { parseOperations } from "./domain.ts";
import { legalPage } from "./Legal.ts";
import { LlmsTxt } from "./queries.ts";

const claudeCode = (origin: string) =>
	`claude mcp add --transport http notara ${origin}/mcp \\
  --header "Authorization: Bearer ntr_your_key_here"`;

const cursor = (origin: string) =>
	JSON.stringify(
		{
			mcpServers: {
				notara: {
					url: `${origin}/mcp`,
					headers: { Authorization: "Bearer ntr_your_key_here" },
				},
			},
		},
		null,
		2,
	);

const events = (origin: string) =>
	`curl -N ${origin}/api/v1/workspaces/<workspaceId>/events \\
  -H "Authorization: Bearer ntr_your_key_here"`;

/**
 * The operation lists come from the server's /llms.txt, itself generated from
 * the operation table: nothing to keep in sync here.
 */
export const AgentsPage = Html.component({
	name: "AgentsPage",
	props: Schema.Struct({ origin: Schema.String }),
	model: Schema.Null,
	message: Schema.Never,
	queries: { llms: { query: LlmsTxt, args: () => ({}) } },
})
	.make({
		init: () => null,
		update: ($) => $.model,
		view: (h) => {
			const { origin } = h.props;
			const ops = AsyncResult.match(h.queries.llms, {
				onInitial: () => null,
				onFailure: () => null,
				onSuccess: ({ value }) => parseOperations(value),
			});
			return legalPage(
				h,
				"Agents",
				h.p.children(
					"Notara exposes the same operations over REST (",
					h.a.attr("href", "/api/docs").children("OpenAPI"),
					"), the ",
					h.code.children("notara"),
					" CLI and an MCP server at ",
					h.code.children(`${origin}/mcp`),
					". Agents can discover them from ",
					h.a.attr("href", "/llms.txt").children("/llms.txt"),
					".",
				),
				h.h2.children("1. Create an API key"),
				h.p.children(
					"In Notara, open the sidebar → API keys and create a key (",
					h.code.children("ntr_…"),
					"). Pick its scope first, see below.",
				),
				h.h2.children("2. Connect Claude Code"),
				h.pre.children(h.code.children(claudeCode(origin))),
				h.h2.children("3. Connect Cursor"),
				h.p.children(
					"Put this in ",
					h.code.children(".cursor/mcp.json"),
					" (or ",
					h.code.children("~/.cursor/mcp.json"),
					" for every project):",
				),
				h.pre.children(h.code.children(cursor(origin))),
				h.h2.children("4. React to changes"),
				h.p.children(
					"Instead of polling, listen to ",
					h.code.children(
						`GET ${origin}/api/v1/workspaces/<workspaceId>/events`,
					),
					" with the same key. It streams server-sent events: each ",
					h.code.children("change"),
					" names the ",
					h.code.children("kind"),
					" (page, block or record), the ",
					h.code.children("op"),
					" (create, update or delete), the ",
					h.code.children("id"),
					" and who made it. You only hear about what the key may read, and a read key may listen.",
				),
				h.pre.children(h.code.children(events(origin))),
				h.h2.children("API key scopes"),
				h.p.children(
					h.strong.children("read"),
					" keys only read: write tools are not listed over MCP and REST refuses them with a 403. ",
					h.strong.children("write"),
					" keys can run every operation, within what their owner may do. Either way, workspace membership and page permissions still apply.",
				),
				ops === null
					? h.p.children(
							"The live list of operations is in ",
							h.a.attr("href", "/llms.txt").children("/llms.txt"),
							".",
						)
					: h.div.children(
							h.h3.children(`Read keys allow (${ops.read.length})`),
							h.ul.children(ops.read.map((o) => h.li.key(o).children(o))),
							h.h3.children(`Write keys also allow (${ops.write.length})`),
							h.ul.children(ops.write.map((o) => h.li.key(o).children(o))),
						),
			);
		},
	})
	.pipe(Component.provide(LlmsTxt.layer));
