import type { Html } from "@effect/ui/html";
import type { ViewType } from "./dbDomain.ts";
import { ui } from "./dbUi.ts";
import * as kit from "./ui/index.ts";

/** packages/app's db/viewTypes: the three ways to render the same records. */
export const VIEW_TYPES = [
	{ value: "table", label: "Table" },
	{ value: "board", label: "Board" },
	{ value: "calendar", label: "Calendar" },
] as const;

/** The toolbar's view-type toggle (ui/Tabs, toggle variant). */
export const viewTypeTabs = <M>(
	h: Html.H<M>,
	current: ViewType,
	toMessage: (viewType: ViewType) => M,
) =>
	h.div
		.class(ui.tabList)
		.attr("role", "tablist")
		.attr("aria-label", "View type")
		.children(
			VIEW_TYPES.map(({ value, label }) =>
				kit
					.tab(h, { look: "dbViewType", on: current === value })
					.key(value)

					.attr("role", "tab")

					.attr("aria-selected", current === value ? "true" : "false")
					.on("click", toMessage(value))
					.children(label),
			),
		);
