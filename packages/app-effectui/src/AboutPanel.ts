import { Component } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Instance } from "./queries.ts";

const FALLBACK_SOURCE = "https://github.com/DnzzL/notara";

/**
 * Version, licence, and where to get the source.
 *
 * AGPL section 13: someone using this instance over a network must be able to
 * get its source. On a modified instance the operator owes THEIR source, not
 * upstream's, which is why the URL is served by the instance rather than
 * compiled in. A licence obligation, so it does not hide behind an admin check.
 */
export const AboutPanel = Html.component({
	name: "AboutPanel",
	model: Schema.Null,
	message: Schema.Never,
	queries: { instance: { query: Instance, args: () => ({}) } },
})
	.make({
		init: () => null,
		update: ($) => $.model,
		view: (h) =>
			AsyncResult.match(h.queries.instance, {
				onInitial: () =>
					h.p.class("text-[13px] text-text-3").children("Loading…"),
				onFailure: () =>
					h.p
						.class("text-[13px] text-text-3")
						.children(
							"Could not read this instance's details. The source is at ",
							h.a
								.class("text-accent underline")
								.attr("href", FALLBACK_SOURCE)
								.attr("target", "_blank")
								.attr("rel", "noreferrer")
								.children("github.com/DnzzL/notara"),
							", unless this instance has been modified.",
						),
				onSuccess: ({ value }) =>
					h.section.children(
						h.h3
							.class(
								"text-[11.5px] font-semibold mb-2.5 text-text-3 uppercase tracking-[0.06em]",
							)
							.children("About this instance"),
						h.dl.class("text-[13px]").children(
							...(
								[
									["Version", h.span.children(value.version)],
									["Licence", h.span.children(value.licence)],
									[
										"Source",
										h.a
											.class("text-accent underline break-all")
											.attr("href", value.sourceUrl)
											.attr("target", "_blank")
											.attr("rel", "noreferrer")
											.children(value.sourceUrl),
									],
								] as const
							).map(([label, content]) =>
								h.div
									.key(label)
									.class("flex gap-3 py-1.5 border-b border-border")
									.children(
										h.dt.class("w-24 shrink-0 text-text-3").children(label),
										h.dd.class("text-text").children(content),
									),
							),
						),
						h.p
							.class("text-[12px] text-text-3 mt-3")
							.children(
								"Notara is free software. You may run, study, modify and redistribute it. If you run a modified version and let others use it over a network, you have to offer them your source too — that is what the link above is for.",
							),
					),
			}),
	})
	.pipe(Component.provide(Instance.layer));
