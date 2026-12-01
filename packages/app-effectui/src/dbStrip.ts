import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";

/**
 * packages/app's compact breakpoint (useIsCompact): below it the table is a
 * field ruler and the board one group at a time. Markup differs, so CSS alone
 * cannot do it.
 */
export const COMPACT = "(max-width: 880px)";

/** The tab an arrow, Home or End key moves to, or null for any other key. */
export const stripTarget = (
	key: string,
	index: number,
	count: number,
): number | null =>
	key === "ArrowRight"
		? Math.min(count - 1, index + 1)
		: key === "ArrowLeft"
			? Math.max(0, index - 1)
			: key === "Home"
				? 0
				: key === "End"
					? count - 1
					: null;

/**
 * packages/app's db/Strip: a real tablist (roving tabindex, arrows, Home/End)
 * driving the list below it (`panelId`).
 */
export const strip = <M>(
	h: Html.H<M>,
	options: {
		readonly label: string;
		readonly panelId: string;
		readonly index: number;
		readonly items: ReadonlyArray<{
			readonly key: string;
			readonly label: View.Children<M, never>;
			readonly count?: number;
		}>;
		readonly select: (index: number) => M;
	},
) => {
	const { label, panelId, index, items, select } = options;
	return h.div
		.class("db-strip")
		.attr("role", "tablist")
		.attr("aria-label", label)
		.on("keydown", ({ key }) => {
			const to = stripTarget(key, index, items.length);
			return to === null ? undefined : select(to);
		})
		.children(
			items.map((item, i) =>
				h.button
					.key(item.key)
					.attr("type", "button")
					.attr("role", "tab")
					.attr("aria-selected", i === index ? "true" : "false")
					.attr("aria-controls", panelId)
					.attr("tabindex", i === index ? "0" : "-1")
					.class(i === index ? "db-strip-tab is-active" : "db-strip-tab")
					.on("click", select(i))
					.children(
						...item.label,
						item.count !== undefined &&
							h.span.class("db-strip-count").children(String(item.count)),
					),
			),
		);
};
