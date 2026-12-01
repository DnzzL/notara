// Class strings copied verbatim from packages/app's database components
// (DatabaseView, db/*, ui/Badge, ui/Input, ui/Tabs, ui/MenuItem), as ui/ does for
// Modal and Button: the port reuses the app's utilities, it does not
// restyle. Keep in step with those files.

const T = "duration-[var(--t)] ease-[var(--ease)]";

/**
 * A column menu row (FieldComponents' menu items, divs there): a button that
 * keeps the header's type. The font family goes inline (`INHERIT_FONT`): the
 * app's unlayered `button { font-family }` beats any utility.
 */
const MENU_ROW = `w-full text-left bg-transparent border-none [text-transform:inherit] [letter-spacing:inherit] px-2.5 py-1.5 rounded-lg cursor-pointer text-[13px] text-text-2 flex items-center gap-1.5 transition-[background,color] ${T} hover:bg-surface-3 hover:text-text`;

export const ui = {
	toolbar: "db-toolbar flex gap-1.5 mb-2.5 items-center flex-wrap py-1",
	toolbarControls: "db-toolbar-controls contents",
	menu: "z-[200] absolute top-[calc(100%+4px)] left-0 bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-lg)] min-w-[200px] py-1",
	tabList: "inline-flex bg-sb border border-border rounded p-0.5 gap-0",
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

	menuRow: MENU_ROW,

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
	calendarEmpty: "bg-surface-2 rounded p-8 text-center text-text-3 text-[14px]",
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
