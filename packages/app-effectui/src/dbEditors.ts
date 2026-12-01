import type { Renderer } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { AsyncResult } from "effect/reactivity";
import { CheckSquare, type Names, optionDot } from "./dbCells.ts";
import { type Field, listValue, type RelatedRecord } from "./dbDomain.ts";
import * as kit from "./ui/index.ts";

// The list editors of packages/app's InlineCellEditor (SelectPopover and
// CellInlineMultiAutocomplete), shared by the table and the record panel.
// The choice logic is pure; the views only draw it.

/** Field types edited by picking from a list. */
export const PICKED = new Set([
	"select",
	"multiSelect",
	"relation",
	"people",
	"page",
]);

/** Where the list editors pick from, beyond the field's own options. */
export interface PickSources {
	readonly members: ReadonlyArray<{
		readonly userId: string;
		readonly name: string;
		readonly email: string;
	}>;
	readonly pages: ReadonlyArray<{
		readonly id: string;
		readonly title: string;
		readonly icon?: string | null;
		readonly isDeleted: boolean;
	}>;
	readonly relationRecords: {
		readonly [databaseId: string]: ReadonlyArray<RelatedRecord>;
	};
}

const valueOr = <A>(
	result: AsyncResult.AsyncResult<A, unknown>,
	fallback: A,
) => (AsyncResult.isSuccess(result) ? result.value : fallback);

/** Where the table's list editors pick from. */
export const sourcesOf = (
	queries: {
		readonly members: AsyncResult.AsyncResult<PickSources["members"], unknown>;
		readonly pages: AsyncResult.AsyncResult<PickSources["pages"], unknown>;
	},
	contents: { readonly relationRecords: PickSources["relationRecords"] } | null,
): PickSources => ({
	members: valueOr(queries.members, []),
	pages: valueOr(queries.pages, []),
	relationRecords: contents?.relationRecords ?? {},
});

/** Member and page names, for people and page cells. */
export const namesOf = (sources: PickSources): Names =>
	Object.fromEntries([
		...sources.members.map(
			(m) => [m.userId, { label: m.name, icon: null }] as const,
		),
		...sources.pages.map(
			(p) => [p.id, { label: p.title, icon: p.icon ?? null }] as const,
		),
	]);

export type PickItem =
	| { readonly _tag: "Clear" }
	| {
			readonly _tag: "Option";
			readonly value: string;
			readonly selected: boolean;
	  }
	| { readonly _tag: "Create"; readonly value: string }
	| {
			readonly _tag: "Entry";
			readonly id: string;
			readonly label: string;
			readonly sub: string | null;
			readonly selected: boolean;
	  };

/** The rows a list editor shows for `query`, in packages/app's order. */
export const pickItems = (
	field: Field,
	value: unknown,
	query: string,
	sources: PickSources,
): ReadonlyArray<PickItem> => {
	const q = query.trim().toLowerCase();
	const chosen = listValue(value);
	if (field.type === "select" || field.type === "multiSelect") {
		const options = field.options ?? [];
		const filtered =
			q === "" ? options : options.filter((o) => o.toLowerCase().includes(q));
		const exact = options.some((o) => o.toLowerCase() === q);
		return [
			...(field.type === "select" && chosen.length > 0 && q === ""
				? [{ _tag: "Clear" } as const]
				: []),
			...filtered.map((o) => ({
				_tag: "Option" as const,
				value: o,
				selected: chosen.includes(o),
			})),
			...(q !== "" && !exact
				? [{ _tag: "Create" as const, value: query.trim() }]
				: []),
		];
	}
	const entries =
		field.type === "people"
			? sources.members.map((m) => ({
					id: m.userId,
					label: m.name,
					sub: m.email,
				}))
			: field.type === "page"
				? sources.pages
						.filter((p) => !p.isDeleted)
						.map((p) => ({ id: p.id, label: p.title, sub: null }))
				: (sources.relationRecords[field.relationTargetDbId ?? ""] ?? []).map(
						(r) => ({ id: r.id, label: r.title, sub: null }),
					);
	return entries
		.filter((e) => q === "" || e.label.toLowerCase().includes(q))
		.map((e) => ({
			_tag: "Entry" as const,
			...e,
			selected: chosen.includes(e.id),
		}));
};

/**
 * What choosing `item` saves: the stored string, and the option to add to
 * the field first when the item creates one.
 */
export const pickChoice = (
	field: Field,
	value: unknown,
	item: PickItem,
): { readonly value: string; readonly newOption: string | null } => {
	const chosen = listValue(value);
	const toggle = (x: string) =>
		JSON.stringify(
			chosen.includes(x) ? chosen.filter((c) => c !== x) : [...chosen, x],
		);
	switch (item._tag) {
		case "Clear":
			return { value: "", newOption: null };
		case "Option":
			return {
				value: field.type === "multiSelect" ? toggle(item.value) : item.value,
				newOption: null,
			};
		case "Create":
			return {
				value: field.type === "multiSelect" ? toggle(item.value) : item.value,
				newOption: item.value,
			};
		case "Entry":
			return { value: toggle(item.id), newOption: null };
	}
};

/** The cursor after `key`, as packages/app's useAutocomplete moves it. */
export const stepPick = (key: string, active: number, count: number) =>
	count === 0
		? 0
		: key === "ArrowDown"
			? (active + 1) % count
			: key === "ArrowUp"
				? (active - 1 + count) % count
				: Math.min(active, count - 1);

const PICK_KEYS: ReadonlySet<string> = new Set([
	"ArrowDown",
	"ArrowUp",
	"Enter",
	"Escape",
	"Tab",
]);

const PLACEHOLDER: Readonly<Record<string, string>> = {
	relation: "Search records…",
	people: "Search people…",
	page: "Search pages…",
};

/**
 * A popover (top layer, so the table's scroll box can't clip it) placed under
 * the element whose `anchorName` is `anchor`, flipped when there's no room:
 * packages/app's calcPopoverPosition, in CSS. On a phone, its bottom sheet.
 */
// `border-0` drops the popover's UA border; the sheet's top border, unlayered
// CSS, still wins over it.
export const popoverClass = (compact: boolean, extra: string) =>
	compact ? "db-popover-sheet text-text border-0" : `m-0 text-text ${extra}`;
export const popoverStyle = (
	compact: boolean,
	anchor: string,
	minWidth: string,
	gap = "2px",
) =>
	compact
		? { inset: "auto 0 0 0", width: "auto" }
		: {
				inset: "auto",
				positionAnchor: anchor,
				positionTryFallbacks: "flip-block, flip-inline",
				top: "anchor(bottom)",
				left: "anchor(left)",
				marginTop: gap,
				marginBottom: gap,
				minWidth,
			};

const ROW =
	"px-2 py-1.5 rounded cursor-pointer flex items-center gap-2 text-text-2 hover:bg-surface-3 hover:text-text";

/**
 * One list editor. For select and multiSelect the caller puts `anchor` on the
 * cell (`anchorName`), so the list sits under it; the others anchor to their
 * own search box.
 */
export const pickerView = <M>(
	h: Html.H<M>,
	o: {
		readonly field: Field;
		readonly items: ReadonlyArray<PickItem>;
		readonly active: number;
		readonly query: string;
		readonly compact: boolean;
		readonly anchor: string;
		readonly input: Renderer.Ref<HTMLInputElement>;
		readonly onQuery: (value: string) => M;
		/** Arrows, Enter, Escape and Tab only. */
		readonly onKey: (key: string) => M;
		readonly onPick: (index: number) => M;
		readonly onClose: M;
	},
) => {
	const listId = `pick-${o.field.id}`;
	const select = o.field.type === "select" || o.field.type === "multiSelect";
	const options = o.field.options ?? [];
	const input = kit
		.input(h)
		.ref(o.input)
		.attr("name", "cell-picker")
		.attr("role", "combobox")
		.attr("aria-label", `Edit ${o.field.name}`)
		.attr("aria-expanded", "true")
		.attr("aria-controls", listId)
		.attr("aria-activedescendant", `${listId}-${o.active}`)
		.attr("autocomplete", "off")
		.value(o.query)
		.on("input", ({ value }) => o.onQuery(value))
		.on(
			"keydown",
			({ key }) => (PICK_KEYS.has(key) ? o.onKey(key) : undefined),
			{
				preventDefault: true,
			},
		);
	const row = (item: PickItem, i: number) => {
		const base = h.div
			.key(item._tag === "Entry" ? item.id : `${item._tag}-${i}`)
			.attr("id", `${listId}-${i}`)
			.attr("role", "option")
			.attr(
				"aria-selected",
				(item._tag === "Option" || item._tag === "Entry") && item.selected
					? "true"
					: "false",
			)
			.on("click", o.onPick(i))
			// Keeps focus in the search box, as the app's rows do.
			.on("mousedown", () => undefined, { preventDefault: "always" });
		const active = i === o.active;
		switch (item._tag) {
			case "Clear":
				return base
					.class(ROW)
					.style({
						borderBottom: "1px solid var(--border)",
						marginBottom: "2px",
						background: active ? "var(--accent-mid)" : undefined,
					})
					.children(
						h.span.style({ fontSize: "14px", opacity: "0.5" }).children("✕"),
						h.span
							.style({ fontSize: "13px", color: "var(--text-3)" })
							.children("Clear"),
					);
			case "Option":
				return base
					.class(ROW)
					.style({
						background: active
							? "var(--accent-mid)"
							: item.selected
								? "var(--hover-ink)"
								: undefined,
					})
					.children(
						h.span.style({
							display: "inline-block",
							background: optionDot(options, item.value),
							borderRadius: "50%",
							width: "8px",
							height: "8px",
							flexShrink: "0",
						}),
						h.span.style({ fontSize: "13px", flex: "1" }).children(item.value),
						item.selected &&
							h.span
								.style({ color: "var(--accent)", fontSize: "14px" })
								.children("✓"),
					);
			case "Create":
				return base
					.class(`${ROW} text-accent hover:bg-accent-dim hover:text-accent`)
					.style({ background: active ? "var(--accent-mid)" : undefined })
					.children(
						h.span.style({ fontSize: "12px", opacity: "0.6" }).children("+"),
						h.span
							.style({ fontSize: "13px" })
							.children("Create ", h.strong.children(`"${item.value}"`)),
					);
			case "Entry":
				return base
					.style({
						padding: "4px 8px",
						borderRadius: "4px",
						cursor: "pointer",
						display: "flex",
						alignItems: "center",
						gap: "8px",
						background: active
							? "var(--accent-mid)"
							: item.selected
								? "var(--hover-ink)"
								: "transparent",
					})
					.children(
						o.field.type === "people"
							? h.span
									.style({
										display: "inline-flex",
										alignItems: "center",
										justifyContent: "center",
										width: "24px",
										height: "24px",
										borderRadius: "50%",
										background: "var(--accent-mid)",
										color: "var(--accent)",
										fontSize: "11px",
										fontWeight: "600",
										flexShrink: "0",
									})
									.children(item.label.charAt(0).toUpperCase())
							: CheckSquare(h, item.selected),
						h.div
							.style({
								display: "flex",
								flexDirection: "column",
								minWidth: "0",
							})
							.children(
								h.span
									.style({
										fontSize: "13px",
										overflow: "hidden",
										textOverflow: "ellipsis",
									})
									.children(item.label || "Untitled"),
								item.sub !== null &&
									h.span
										.style({
											fontSize: "11px",
											color: "var(--text-3)",
											overflow: "hidden",
											textOverflow: "ellipsis",
										})
										.children(item.sub),
							),
					);
		}
	};
	const list = (rows: ReadonlyArray<PickItem>, empty: string) =>
		h.div
			.attr("id", listId)
			.attr("role", "listbox")
			.attr("aria-label", o.field.name)
			// SelectPopover spaces its rows 1px; CellInlineMultiAutocomplete doesn't.
			.class(select ? "flex flex-col gap-px" : "flex flex-col")
			.children(
				rows.map(row),
				rows.length === 0 &&
					h.div
						.style({
							padding: "8px 12px",
							color: "var(--text-3)",
							fontSize: "13px",
						})
						.children(empty),
			);
	const close = ({ newState }: { readonly newState: string }) =>
		newState === "closed" ? o.onClose : undefined;

	if (select)
		// SelectPopover: the search box sits in the popover, under the cell.
		return h.div
			.popover("auto", true)
			.on("toggle", close)
			.class(
				popoverClass(
					o.compact,
					"bg-surface border border-border-mid rounded shadow-[var(--shadow-lg)] p-1 max-h-[360px] overflow-y-auto",
				),
			)
			.style(popoverStyle(o.compact, o.anchor, "200px"))
			.children(
				input
					.class(
						"w-full px-2 py-[7px] border border-border rounded text-[13px] outline-none box-border mb-1 bg-surface-2 text-text [font-family:var(--font-ui)] focus:border-accent",
					)
					.attr("placeholder", "Search or create…"),
				list(o.items, "No options"),
			);

	// CellInlineMultiAutocomplete: the search box replaces the cell's value,
	// the list floats under it. The box is outside the popover, so the list
	// is "manual" and leaving the box closes the editor, as in the app.
	return [
		h.div
			.key("box")
			.class("flex flex-wrap gap-1 items-center")
			.style({
				anchorName: o.anchor,
				border: "1px solid var(--accent)",
				borderRadius: "4px",
				padding: "2px 4px",
				minHeight: "28px",
				cursor: "text",
			})
			.children(
				input
					.on("blur", o.onClose)
					.class(
						"min-w-[60px] flex-1 border-none outline-none text-[13px] bg-transparent",
					)
					.style({
						fontFamily: "var(--font-ui)",
						padding: "0",
						margin: "0",
					})
					// As the app: no placeholder once something is picked.
					.attr(
						"placeholder",
						o.items.some((i) => "selected" in i && i.selected)
							? ""
							: (PLACEHOLDER[o.field.type] ?? "Search…"),
					),
			),
		h.div
			.key("list")
			.popover("manual", true)
			.class(popoverClass(o.compact, "overflow-auto"))
			.style({
				...popoverStyle(o.compact, o.anchor, "200px", "4px"),
				...(o.compact
					? {}
					: {
							// As wide as the box, 200px at least.
							width: "anchor-size(width)",
							background: "var(--surface)",
							border: "1px solid var(--border)",
							borderRadius: "8px",
							boxShadow: "var(--shadow-lg)",
							padding: "8px",
							maxHeight: "260px",
							// As the app: pushed back 4px inside the right edge, not
							// flipped under the box.
							left: "min(anchor(left), calc(100% - 4px - max(200px, anchor-size(width))))",
							positionTryFallbacks: "flip-block",
						}),
			})
			.children(list(o.items, "No results")),
	];
};
