import type { Html } from "effect/ui/html";
import { type Field, listValue } from "./dbDomain.ts";
import { ui } from "./dbUi.ts";
import { tryEvaluate } from "./lib/formula.ts";
import { splitMultiSelect } from "./lib/multiSelect.ts";

// Read-only cell rendering, shared by the table and the board. A port of
// the old front's CellDisplay, one branch per field type.

const SELECT_DOTS = [
	"var(--text-3)",
	"#A1663B",
	"var(--warning)",
	"#C9A227",
	"var(--success)",
	"#2B7FB8",
	"#5B5BD6",
	"#C2408A",
	"var(--danger)",
];

/** An option's colour: its rank in the field's options. */
export const optionDot = (options: ReadonlyArray<string>, value: string) =>
	SELECT_DOTS[Math.max(options.indexOf(value), 0) % SELECT_DOTS.length]!;

/** A select value: a dot alone (`bare`) or inside an outline chip. */
export const SelectPill = <M>(
	h: Html.H<M>,
	options: ReadonlyArray<string>,
	value: string,
	bare: boolean,
) =>
	h.span
		.class(ui.badge(bare ? "dot" : "outline"))
		.children(
			h.i.class(ui.badgeDot).style({ background: optionDot(options, value) }),
			value,
		);

const VALUE = { fontSize: "13px", color: "var(--text)" } as const;
const CHIPS = {
	display: "flex",
	gap: "4px",
	flexWrap: "wrap",
	padding: "2px 0",
} as const;

const Empty = <M>(h: Html.H<M>) =>
	h.span.style({ color: "var(--text-3)" }).children(" ");

export const Checkbox = <M>(h: Html.H<M>, checked: boolean) =>
	h.div
		.style({
			display: "flex",
			justifyContent: "center",
			alignItems: "center",
			height: "24px",
		})
		.children(CheckSquare(h, checked));

/** The 18px box alone: the cell centres it in a 24px row, a picker row doesn't. */
export const CheckSquare = <M>(h: Html.H<M>, checked: boolean) =>
	h.div
		.style({
			width: "18px",
			height: "18px",
			borderRadius: "3px",
			border: checked ? "none" : "1.5px solid var(--border-mid)",
			background: checked ? "var(--accent)" : "transparent",
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
		})
		.children(
			checked &&
				h.svg
					.attr("width", "12")
					.attr("height", "12")
					.attr("viewBox", "0 0 12 12")
					.attr("fill", "none")
					.children(
						h.path
							.attr("d", "M10 3L4.5 8.5L2 6")
							.attr("stroke", "white")
							.attr("stroke-width", "1.5")
							.attr("stroke-linecap", "round")
							.attr("stroke-linejoin", "round"),
					),
		);

/** A member's or a page's name and icon, by id, for people and page cells. */
export type Names = {
	readonly [id: string]: {
		readonly label: string;
		readonly icon: string | null;
	};
};

export const CellDisplay = <M>(
	h: Html.H<M>,
	field: Field,
	values: { readonly [name: string]: unknown },
	relationTitles: { readonly [id: string]: string },
	names: Names = {},
	/**
	 * A page chip's click. Where given, it answers every click (the host's
	 * handler for the cell is not reached under it): the modifier one opens
	 * the page, the plain one is the cell's own click.
	 */
	onPage?: (pageId: string, modifier: boolean) => M,
) => {
	const value = values[field.name];
	if (field.type === "formula") {
		const result = tryEvaluate(field.formula, values);
		if (!result.ok)
			return h.span
				.style({
					fontSize: "12px",
					color: "var(--danger)",
					fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
				})
				.attr("title", result.error)
				.children("#ERR");
		const v = result.value;
		if (v === null || v === "") return Empty(h);
		return h.span
			.style(VALUE)
			.children(
				typeof v === "number"
					? Number.isFinite(v)
						? v.toLocaleString(undefined, { maximumFractionDigits: 6 })
						: String(v)
					: typeof v === "boolean"
						? v
							? "✓"
							: ""
						: v,
			);
	}
	// Empty comes first, as in the old front: a checkbox never set shows nothing.
	if (value === null || value === undefined || value === "") return Empty(h);
	if (field.type === "checkbox")
		return Checkbox(h, value === true || value === "true");
	switch (field.type) {
		case "select":
			return SelectPill(h, field.options ?? [], String(value), true);
		case "multiSelect": {
			const { shown, hidden } = splitMultiSelect([...listValue(value)]);
			if (shown.length === 0) return Empty(h);
			return h.span.class("db-multiselect").children(
				shown.map((v) => SelectPill(h, field.options ?? [], v, false).key(v)),
				hidden.length > 0 &&
					h.span
						.class(ui.badge("neutral"))
						.attr("title", hidden.join(", "))
						.children(`+${hidden.length}`),
			);
		}
		case "number":
			return h.span.style(VALUE).children(Number(value).toLocaleString());
		case "relation": {
			const ids = listValue(value);
			if (ids.length === 0) return Empty(h);
			return h.div.style(CHIPS).children(
				ids.map((id) =>
					h.span
						.key(id)
						.class(ui.relation)
						.children(relationTitles[id] || "Untitled"),
				),
			);
		}
		case "page": {
			const ids = listValue(value);
			if (ids.length === 0) return Empty(h);
			// the old front's PageChip.
			const hint = navigator.platform.includes("Mac") ? "⌘" : "Ctrl";
			return h.div.style(CHIPS).children(
				ids.map((id) => {
					const title = names[id]?.label || id.slice(0, 8);
					const chip = h.span
						.key(id)
						.class(
							"inline-flex items-center gap-1 bg-surface-3 border border-border rounded px-2 py-0.5 text-[12.5px] cursor-pointer max-w-[200px] overflow-hidden text-ellipsis whitespace-nowrap text-text-2 transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-4 hover:text-text",
						)
						.attr("title", `${title} — ${hint}-click to open`);
					return (
						onPage === undefined
							? chip
							: chip.on("click", ({ meta, ctrl }) => onPage(id, meta || ctrl))
					).children(
						h.span.class("opacity-70").children(names[id]?.icon || "📄"),
						h.span.children(title),
					);
				}),
			);
		}
		case "people": {
			const ids = listValue(value);
			if (ids.length === 0) return Empty(h);
			// the old front's PeopleChip.
			return h.div
				.style({ ...CHIPS, gap: "6px", alignItems: "center" })
				.children(
					ids.map((id) => {
						const name = names[id]?.label || id.slice(0, 8);
						return h.span
							.key(id)
							.class(
								"inline-flex items-center gap-[5px] bg-surface-3 border border-border rounded-full py-px pl-[3px] pr-2 text-[12.5px] max-w-[200px] text-text-2",
							)
							.attr("title", name)
							.children(
								h.span
									.class(
										"inline-flex items-center justify-center w-5 h-5 rounded-full bg-accent-dim text-accent-2 text-[10px] font-semibold shrink-0",
									)
									.children(name.charAt(0).toUpperCase()),
								h.span
									.class("overflow-hidden text-ellipsis whitespace-nowrap")
									.children(name),
							);
					}),
				);
		}
		default:
			return h.span.style(VALUE).children(String(value));
	}
};
