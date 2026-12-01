// Class strings copied verbatim from packages/app's database components
// (DatabaseView, db/*, ui/Badge, ui/Input, ui/Tabs, ui/MenuItem), as ui/ does
// does for Modal and Button: the port reuses the app's utilities, it does not
// restyle. Keep in step with those files.

const T = "duration-[var(--t)] ease-[var(--ease)]";
// No `leading-none`: every variant below sets a text size, and tailwind-merge
// drops it next to one, as packages/app's buttonClass does.
const BUTTON = `inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] ${T} disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3`;

/**
 * A column menu row (FieldComponents' menu items, divs there): a button that
 * keeps the header's type. The font family goes inline (`INHERIT_FONT`): the
 * app's unlayered `button { font-family }` beats any utility.
 */
const MENU_ROW = `w-full text-left bg-transparent border-none [text-transform:inherit] [letter-spacing:inherit] px-2.5 py-1.5 rounded-lg cursor-pointer text-[13px] text-text-2 flex items-center gap-1.5 transition-[background,color] ${T} hover:bg-surface-3 hover:text-text`;

export const ui = {
	toolbar: "db-toolbar flex gap-1.5 mb-2.5 items-center flex-wrap py-1",
	toolbarControls: "db-toolbar-controls contents",
	/** ui/Button ghost sm. */
	ghost: `${BUTTON} text-text-3 hover:text-text py-[5px] px-[11px] text-[12.5px]`,
	/** The view switcher's trigger: ghost, in ink. */
	ghostInk: `${BUTTON} hover:text-text py-[5px] px-[11px] text-[12.5px] text-text`,
	/** ui/IconButton ghost sm. */
	iconButton: `${BUTTON} text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-sm`,
	menu: "z-[200] absolute top-[calc(100%+4px)] left-0 bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-lg)] min-w-[200px] py-1",
	menuItem: (active: boolean) =>
		`flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] rounded transition-[background,color] ${T} disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 px-2.5 py-[7px] text-[13px] rounded-none data-[active]:bg-surface-3 ${active ? "bg-accent-dim text-accent-2 font-medium" : "text-text-2 hover:bg-surface-3 hover:text-text"}`,
	tabList: "inline-flex bg-sb border border-border rounded p-0.5 gap-0",
	tab: (active: boolean) =>
		`border-none cursor-pointer font-medium transition-[background,color,box-shadow] ${T} whitespace-nowrap py-1 px-3 rounded-sm text-[12px] ${active ? "bg-accent text-white" : "bg-transparent text-text-3 hover:text-text-2"}`,
	groupBySelect:
		"border border-border rounded px-2 py-[3px] text-[13px] bg-surface text-text cursor-pointer [font-family:var(--font-ui)]",
	chips: "flex flex-wrap gap-2 items-center",
	chip: "flex flex-wrap gap-1 items-center bg-surface-2 rounded py-1 px-2 border border-border",
	/** ui/Input and ui/Select. */
	field: (size: "sm" | "md", extra = "") =>
		`w-full bg-surface border text-text font-[inherit] rounded-sm transition-[border-color,box-shadow] ${T} outline-none placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed border-border-mid ${size === "sm" ? "px-[7px] py-[3px] text-[12px]" : "px-[11px] py-[7px] text-[13px]"} ${extra}`,

	table: "db-table w-full border-collapse table-auto",
	gutterTh: "w-11 min-w-[44px]",
	titleTh:
		"relative px-2.5 py-1.5 align-middle border-r border-border last:border-r-0 font-medium text-[11.5px] text-text-2 sticky top-0 z-[3] text-left",
	fieldTh:
		"group/th relative px-2.5 py-1.5 align-middle border-r border-border last:border-r-none font-medium text-[11.5px] text-text-2 sticky top-0 z-[3] text-left hover:bg-surface-3",
	thLabel: "flex items-center gap-2 cursor-pointer select-none pl-[18px]",
	row: `transition-[background] ${T} hover:bg-surface-2`,
	gutterTd: "w-11 min-w-[44px] px-0.5 py-1 align-middle relative",
	grip: "flex items-center justify-center text-text-3 px-0.5 py-1 rounded select-none text-[16px] leading-none tracking-[1px]",
	titleTd:
		"px-2 py-1.5 border-b border-border border-r border-border last:border-r-0 align-middle min-h-[32px] relative font-medium text-[14px] min-w-[180px] text-text",
	titleCell:
		"px-1.5 py-1 rounded cursor-text min-h-[24px] text-text font-medium hover:bg-surface-3",
	titleInput:
		"w-full border-[1.5px] border-accent rounded px-1.5 py-[3px] text-[14px] font-medium outline-none bg-surface text-text [font-family:var(--font-ui)]",
	cellTd:
		"db-cell px-2 py-[3px] border-b border-border border-r border-border last:border-r-0 align-middle min-h-[32px] relative",
	cell: `px-1.5 py-1 rounded cursor-pointer min-h-[24px] transition-[background] ${T} text-text-2 hover:bg-surface-3 hover:text-text`,
	emptyTd: "text-text-3 text-[13px] pt-7 pb-3 px-3 text-center italic",
	/** ui/ListButton, as the "+ New record" row. */
	newRecord: `flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] transition-[background,color] ${T} disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 text-text-2 hover:bg-surface-3 hover:text-text text-[13px] rounded-none border-t border-border px-3.5 py-2.5`,

	/** The header's "+": ui/IconButton ghost sm (its default), at 16px. */
	addProperty: `${BUTTON} text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[16px]`,
	/** A row's "↗": ui/IconButton ghost sm (its default), at 13px, accent on hover. */
	openRecord: `${BUTTON} text-text-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[13px] hover:text-accent`,
	/** A saved view's row action (★ ✏️ 🗑️): ui/IconButton ghost md, at 11px. */
	viewAction: `${BUTTON} text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-8 h-8 text-[11px]`,
	menuRow: MENU_ROW,
	/** The current type in the "change type" list: what tailwind-merge leaves. */
	menuRowActive: MENU_ROW.replace("bg-transparent ", "bg-accent-dim ").replace(
		"text-text-2 ",
		"text-accent ",
	),

	/** ui/Badge. */
	badge: (variant: "dot" | "outline" | "neutral") =>
		`inline-flex items-center gap-1.5 whitespace-nowrap leading-5 text-[12.5px] ${variant === "dot" ? "text-text-2" : variant === "outline" ? "border border-border text-text-2 px-[7px] rounded-sm bg-transparent" : "bg-surface-3 text-text-2 px-[7px] rounded-sm"}`,
	badgeDot: "w-1.5 h-1.5 rounded-full shrink-0",
	relation:
		"inline-block bg-accent-dim border border-[var(--accent-glow)] text-accent-2 rounded px-2 py-0.5 text-[12.5px] max-w-[200px] overflow-hidden text-ellipsis whitespace-nowrap",

	board:
		"flex gap-3.5 pt-3 pb-5 overflow-x-auto min-h-[300px] [&::-webkit-scrollbar]:h-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm",
	column: `group min-w-[268px] max-w-[300px] bg-surface-2 border border-border rounded px-2.5 py-3 flex flex-col max-h-[62vh] transition-[background,border-color] ${T} relative`,
	columnHead:
		"text-[11px] text-text-3 mb-2.5 ml-0.5 font-bold tracking-[0.07em] uppercase flex items-center gap-1.5",
	columnBody: (over: boolean) =>
		`flex flex-col gap-[7px] flex-1 overflow-y-auto min-h-[40px] py-0.5 [&::-webkit-scrollbar]:w-[3px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm${over ? " bg-[var(--accent-dim)] rounded outline-2 outline-dashed outline-border-mid -outline-offset-2" : ""}`,
	card: `group bg-surface border border-border rounded py-2.5 px-3 cursor-pointer transition-[border-color,box-shadow,opacity] ${T} relative hover:border-[var(--accent-glow)] hover:shadow-sm`,
	cardTitle: "text-[13.5px] font-medium text-text block leading-[1.45] pl-5",
	cardProp: "flex items-baseline gap-[5px] text-[12px]",
	cardPropName: "font-medium text-text-3 shrink-0",
	addCard: `w-full bg-transparent border-[1.5px] border-dashed border-border-mid rounded py-[7px] px-3 text-[13px] text-text-3 cursor-pointer transition-[border-color,color] ${T} hover:border-accent hover:text-accent`,

	/** CalendarView: month stepper, grid, day cells, record chips. */
	calendarNav: "flex items-center gap-3 mb-3",
	calendarMonth:
		"text-[15px] font-semibold text-text min-w-[140px] text-center",
	calendarDayName: "text-[11px] font-semibold text-text-3 text-center py-1",
	calendarGrid: "grid grid-cols-7 border-l border-t border-border",
	calendarCell: (inMonth: boolean) =>
		`border-r border-b border-border min-h-[96px] p-1.5 relative group ${inMonth ? "bg-surface" : "bg-surface-2"}`,
	calendarDate: (today: boolean, inMonth: boolean) =>
		`text-[12px] font-medium w-6 h-6 flex items-center justify-center rounded-full ${today ? "bg-accent text-white" : inMonth ? "text-text" : "text-text-3"}`,
	/** ui/IconButton ghost sm at 16px, shown on cell hover. */
	calendarAdd: `${BUTTON} text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[16px] opacity-0 group-hover:opacity-100`,
	calendarChip: `w-full text-left bg-surface-3 border border-border rounded-sm px-1.5 py-0.5 text-[11.5px] text-text truncate cursor-pointer transition-[background,border-color] ${T} hover:bg-surface-4 hover:border-border-mid`,
	calendarEmpty: "bg-surface-2 rounded p-8 text-center text-text-3 text-[14px]",
	calendarInput:
		"w-full border border-border rounded px-3 py-2 text-[14px] bg-surface text-text placeholder:text-text-3 outline-none focus:border-accent [font-family:var(--font-ui)]",
} as const;

/** See MENU_ROW. */
export const INHERIT_FONT = { fontFamily: "inherit" } as const;

/** packages/app's db Popover box (CellComponents' Popover). */
export const popoverBox = {
	background: "var(--surface)",
	border: "1px solid var(--border)",
	borderRadius: "8px",
	boxShadow: "var(--shadow-lg)",
	padding: "8px",
	maxHeight: "70vh",
	overflow: "auto",
} as const;

/** packages/app's inline cell editors (InlineCellEditor). */
export const cellEditorStyle = {
	width: "100%",
	border: "1px solid var(--accent)",
	borderRadius: "4px",
	padding: "2px 4px",
	fontSize: "13px",
	outline: "none",
} as const;
