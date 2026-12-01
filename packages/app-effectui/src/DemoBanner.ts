import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import * as kit from "./ui/index.ts";

export const DemoBannerMessage = UiSchema.TaggedEnum({ ClickedDismiss: {} });

/**
 * Strip at the top of a demo workspace so the visitor knows the data is
 * temporary. Dismissible for the current view; it comes back on reload, which is
 * the point: the workspace really does disappear.
 */
export const DemoBanner = Html.component({
	name: "DemoBanner",
	model: Schema.Struct({ dismissed: Schema.Boolean }),
	message: DemoBannerMessage,
	restore: false,
}).make({
	init: () => ({ dismissed: false }),
	update: { ClickedDismiss: ($) => $.evolve({ dismissed: true }) },
	view: (h, model) =>
		model.dismissed
			? h.span.attr("hidden", "")
			: h.div
					.class("demo-banner")
					.children(
						h.span.children(
							"You're in a ",
							h.strong.children("temporary demo workspace"),
							". It's wiped automatically, so don't keep anything you need here.",
						),
						kit
							.button(h, { look: "demoDismiss" })
							.attr("aria-label", "Dismiss demo notice")
							.on("click", DemoBannerMessage.ClickedDismiss())
							.children("×"),
					),
});
