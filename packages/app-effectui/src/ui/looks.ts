// Every named recipe of the kit: the one place a screen's own classes live.
// Moved verbatim from the screens, so they render as before.

import { core } from "./recipe.ts";

export const looks = {
	button: {
		blockAddBelow: core(
			{ variant: "ghost", size: "sm", icon: true },
			"w-[22px] h-[22px] text-[18px]",
		),
		embedCreate: core({ variant: "primary", size: "sm" }, "w-full mt-1"),
		backLink: core({ variant: "ghost", size: "sm" }, "mb-[18px]"),
		bannerDismiss:
			"bg-transparent border-none cursor-pointer text-text-3 text-sm px-0.5",
		boardOpenRecord: {
			off: "inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[13px] hover:text-accent absolute top-1.5 right-1.5 z-[1]",
			on: "inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[13px] hover:text-accent absolute top-1.5 right-1.5 z-[1] opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
		},
		addCard:
			"w-full bg-transparent border-[1.5px] border-dashed border-border-mid rounded py-[7px] px-3 text-[13px] text-text-3 cursor-pointer transition-[border-color,color] duration-[var(--t)] ease-[var(--ease)] hover:border-accent hover:text-accent",
		dbStripNew: "db-strip-new",
		boardCard: "db-board-card",
		calendarClose:
			"bg-transparent border-none text-[17px] cursor-pointer text-text-3 p-1.5 rounded transition-[all] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
		calendarAdd:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[16px] opacity-0 group-hover:opacity-100",
		calendarChip:
			"w-full text-left bg-surface-3 border border-border rounded-sm px-1.5 py-0.5 text-[11.5px] text-text truncate cursor-pointer transition-[background,border-color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-4 hover:border-border-mid",
		agendaRow: "db-agenda-row",
		iconGhost:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-sm",
		ghost:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text py-[5px] px-[11px] text-[12.5px]",
		rowRemove:
			"bg-transparent border-none text-text-3 cursor-pointer text-[12px] p-1 rounded transition-all duration-[var(--t)] ease-[var(--ease)] hover:text-danger hover:bg-danger-dim",
		iconPicker:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer leading-none whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent text-text-3 hover:bg-surface-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 hover:text-text w-[38px] h-[38px] text-[2.4em]",
		favoriteStar:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer leading-none whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent text-text-3 hover:bg-surface-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[20px] hover:text-star",
		chipButton:
			"px-2 py-1 border border-border rounded text-[11px] cursor-pointer bg-surface-2 text-text-2 hover:bg-surface-3 disabled:opacity-50",
		sharedRemove:
			"bg-transparent border-none text-text-3 cursor-pointer text-[12px] p-1 rounded transition-all duration-[var(--t)] ease-[var(--ease)] hover:text-danger hover:bg-danger-dim disabled:opacity-50",
		tableOpenRecord: {
			off: "inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[13px] hover:text-accent",
			on: "inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[13px] hover:text-accent opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100",
		},
		newRecord:
			"flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 text-text-2 hover:bg-surface-3 hover:text-text text-[13px] rounded-none border-t border-border px-3.5 py-2.5",
		rulerName: "n",
		rulerValue: "v",
		sheetScrim: "db-sheet-scrim",
		plain: "",
		sortToggle:
			"contents bg-transparent border-none p-0 cursor-pointer [text-transform:inherit] [letter-spacing:inherit] text-inherit",
		columnMenuTrigger:
			"bg-transparent border-none text-inherit [letter-spacing:inherit] text-[10px] opacity-0 transition-opacity duration-[150ms] ml-auto px-1 cursor-pointer group-hover/th:opacity-50! focus-visible:opacity-50",
		headerLabel:
			"flex items-center gap-2 cursor-pointer select-none pl-[18px] w-full bg-transparent border-none py-0 pr-0 text-inherit text-left [text-transform:inherit] [letter-spacing:inherit]",
		rowButton: "w-full text-left border-none",
		addProperty:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-7 h-7 text-[16px]",
		rowButtonBare: "w-full text-left bg-transparent border-none",
		backlinkToggle: "hover:bg-surface-2 rounded w-full",
		backlinkRow: "hover:bg-surface-2 rounded block w-full",
		emptyBlock:
			"flex flex-col items-center justify-center gap-2 w-full min-h-[100px] text-center rounded border-2 border-dashed border-border-mid bg-transparent cursor-pointer transition-[border-color,background] duration-[var(--t)] ease-[var(--ease)] hover:border-accent hover:bg-accent-dim max-[880px]:min-h-[80px]",
		newBlockBar:
			"group flex items-center gap-2 py-1.5 pl-[52px] pr-0 mt-1 opacity-35 cursor-pointer transition-opacity duration-[var(--t)] ease-[var(--ease)] border-none bg-transparent w-full text-left text-[14px] text-text-3 hover:opacity-70 active:opacity-100 max-[880px]:pl-3 max-[880px]:opacity-60",
		fab: "fab-add-block",
		blockHandle:
			"flex items-center justify-center w-6 h-6 cursor-grab shrink-0 mt-0.5 rounded border-none bg-transparent p-0 text-text-3 transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 active:cursor-grabbing",
		pdfCardAction: "block-pdf-card-btn",
		chipRemove:
			"bg-transparent border-none cursor-pointer text-text-3 text-[14px] p-0 pl-1 leading-none opacity-0 transition-[opacity] duration-[var(--t)] ease-[var(--ease)] group-hover:opacity-100 hover:opacity-100",
		addPeople:
			"bg-transparent border-[1.5px] border-dashed border-border-mid rounded-full w-7 h-7 inline-flex items-center justify-center cursor-pointer text-text-3 text-[16px] transition-[border-color,color] duration-[var(--t)] ease-[var(--ease)] hover:border-accent hover:text-accent",
		consentSecondary: "consent-btn consent-btn-secondary",
		consentPrimary: "consent-btn consent-btn-primary",
		demoDismiss: "demo-banner-dismiss",
		emojiCell:
			"text-[19px] leading-none bg-transparent border-none cursor-pointer p-[3px] rounded transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 w-9 h-9 flex items-center justify-center data-[active]:bg-surface-3",
		emojiRemove:
			"shrink-0 bg-transparent border border-border rounded text-[12px] px-2 py-1.5 cursor-pointer text-text-3 transition-[background,color,border-color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text hover:border-border-mid leading-none",
		authSubmit: "auth-submit",
		importFileRemove: "import-file-remove",
		landingSecondary: "landing-cta-secondary",
		oauth: "oauth-btn",
		authToggle: "auth-toggle",
		tourClose:
			"bg-transparent border-none cursor-pointer text-[var(--text-3)] p-1 -mt-0.5 -mr-1 rounded shrink-0 flex items-center justify-center hover:text-[var(--text)] hover:bg-surface-3 transition-colors",
		tourAction: {
			off: "text-[13px] font-medium px-[14px] py-[7px] rounded-md border cursor-pointer whitespace-nowrap transition-colors bg-[var(--accent)] text-white border-[var(--accent)] hover:bg-[var(--accent-2)]",
			on: "text-[13px] font-medium px-[14px] py-[7px] rounded-md border cursor-pointer whitespace-nowrap transition-colors bg-surface text-[var(--text)] border-[var(--border-mid)] hover:bg-surface-2",
		},
		pageMenuTrigger:
			"text-[18px] bg-transparent border-none cursor-pointer text-text-3 px-2.5 py-1.5 rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text-2",
		recordValue:
			"block w-full text-left bg-transparent border-none px-[7px] py-1 rounded cursor-pointer min-h-[24px] pointer-coarse:min-h-11 pointer-coarse:flex pointer-coarse:items-center pointer-coarse:bg-surface-2 text-text-2 transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text disabled:cursor-default",
		searchTrigger:
			"flex-1 flex items-center justify-between gap-2 px-2.5 py-[7px] border border-border-mid bg-surface rounded cursor-pointer text-[12.5px] text-text-sb-3 transition-[background,border-color,color] duration-[var(--t)] ease-[var(--ease)] hover:border-text hover:text-text-sb-2 [&_kbd]:font-[var(--font-mono)] [&_kbd]:text-[10px] [&_kbd]:text-text-sb-3 [&_kbd]:bg-surface-3 [&_kbd]:border [&_kbd]:border-border [&_kbd]:rounded-sm [&_kbd]:px-[5px] [&_kbd]:py-px",
		sidebarExpand:
			"bg-transparent border-none cursor-pointer text-text-sb-3 text-[13px] px-[5px] py-[3px] rounded-lg transition-[color,background] duration-[var(--t)] ease-[var(--ease)] hover:bg-sb-2 hover:text-text-sb",
		sidebarCaret:
			"inline-flex items-center justify-center w-3.5 h-3.5 p-0 bg-transparent border-none text-[8px] text-text-sb-3 cursor-pointer transition-[transform,color] duration-[var(--t)] ease-[var(--ease)] shrink-0 rounded-sm data-[state=open]:rotate-90 data-[state=closed]:rotate-0 hover:text-text-sb-2 hover:bg-sb-2",
		sidebarMore: {
			off: "bg-transparent border-none cursor-pointer text-text-sb-3 px-1 py-px pointer-coarse:px-3 pointer-coarse:py-2.5 text-[14px] leading-none rounded ml-auto opacity-0 pointer-coarse:opacity-100 transition-opacity duration-[var(--t)] ease-[var(--ease)] shrink-0 group-hover:opacity-100 focus:opacity-100 hover:bg-sb-3 hover:text-text-sb",
			on: "bg-transparent border-none cursor-pointer text-text-sb-3 px-1 py-px pointer-coarse:px-3 pointer-coarse:py-2.5 text-[14px] leading-none rounded ml-auto opacity-0 pointer-coarse:opacity-100 transition-opacity duration-[var(--t)] ease-[var(--ease)] shrink-0 group-hover:opacity-100 focus:opacity-100 hover:bg-sb-3 hover:text-text-sb opacity-100",
		},
		sidebarCollapse:
			"shrink-0 bg-transparent border-none cursor-pointer text-text-sb-3 text-[15px] w-7 h-7 flex items-center justify-center rounded transition-[color,background] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)] hover:text-text-sb max-[880px]:hidden",
		sidebarFooter:
			"flex items-center gap-2 bg-transparent border-none cursor-pointer px-2.5 py-1.5 text-[12.5px] text-text-sb-3 rounded-lg text-left transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)] hover:text-text-sb",
		sidebarEmptyCta:
			"px-3 py-[5px] bg-accent text-white border-none rounded-lg cursor-pointer text-[12px] font-medium transition-opacity duration-[var(--t)] ease-[var(--ease)] hover:opacity-[0.88]",
		toastClose: "toast-close",
		viewRefSecondary:
			"bg-transparent border border-border rounded px-2 py-1 text-[12px] cursor-pointer text-text-2 hover:bg-surface-3",
		viewRefPrimary:
			"bg-accent text-white border-none rounded px-2 py-1 text-[12px] cursor-pointer hover:opacity-90 disabled:opacity-50",
		viewActionDanger:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-8 h-8 text-[11px] hover:text-danger",
		viewAction:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-8 h-8 text-[11px]",
		viewActionAccent:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 text-text-3 hover:text-text justify-center aspect-square p-0 pointer-coarse:min-w-11 w-8 h-8 text-[11px] hover:text-accent",
		viewSwitch:
			"inline-flex items-center gap-1.5 font-semibold border rounded-sm cursor-pointer whitespace-nowrap tracking-[0.005em] transition-[background,color,border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none pointer-coarse:min-h-11 bg-transparent border-transparent hover:bg-surface-3 hover:text-text py-[5px] px-[11px] text-[12.5px] text-text",
		mobileMenu: "mobile-menu-btn",
		workspaceTrigger:
			"flex items-center gap-[9px] flex-1 min-w-0 bg-transparent border-none cursor-pointer px-2 py-1.5 rounded text-[13.5px] text-text-sb [font-family:var(--font-ui)] transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-[var(--hover-ink)]",
	},
	menuItem: {
		slashCommand: {
			off: "flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13.5px] text-text-2 rounded font-[family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
			on: "flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13.5px] text-text-2 rounded font-[family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text bg-accent-dim text-accent",
		},
		block:
			"flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13px] text-text-2 rounded-md transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-40 disabled:cursor-default disabled:pointer-events-none hover:bg-surface-3 hover:text-text data-[active]:bg-surface-3 data-[active]:text-text",
		blockDanger:
			"flex items-center gap-2.5 w-full px-2.5 py-2 border-none bg-transparent cursor-pointer text-left text-[13px] rounded-md transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-40 disabled:cursor-default disabled:pointer-events-none text-danger hover:bg-danger-dim hover:text-danger data-[active]:text-text data-[active]:bg-danger-dim",
		pickerRow:
			"flex items-center gap-2 px-2 py-[7px] border-none bg-transparent cursor-pointer rounded text-[13px] text-text-2 text-left [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
		peopleRow:
			"flex items-center gap-2 w-full px-2 py-1.5 bg-transparent border-none rounded cursor-pointer text-left text-[13px] text-text transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3",
		pageMenu:
			"flex items-center gap-2 w-full px-2.5 py-[7px] bg-transparent border-none cursor-pointer text-[13px] text-text-2 text-left rounded-lg [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text data-[active]:bg-surface-3 data-[active]:text-text",
		sidebarRow:
			"flex items-center gap-2.5 w-full bg-transparent border-none text-left px-2.5 py-2 text-[13px] rounded-md cursor-pointer [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] text-text-2 hover:bg-surface-3 hover:text-text",
		sidebarRowDanger:
			"flex items-center gap-2.5 w-full bg-transparent border-none text-left px-2.5 py-2 text-[13px] rounded-md cursor-pointer [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] text-danger hover:bg-danger-dim hover:text-danger",
		viewMenu: {
			off: "flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 px-2.5 py-[7px] text-[13px] rounded-none data-[active]:bg-surface-3 text-text-2 hover:bg-surface-3 hover:text-text rounded-none data-[active]:bg-surface-3",
			on: "flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 px-2.5 py-[7px] text-[13px] rounded-none data-[active]:bg-surface-3 bg-accent-dim text-accent-2 font-medium rounded-none data-[active]:bg-surface-3",
		},
		workspaceRow: {
			off: "flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 text-text-2 hover:bg-surface-3 hover:text-text px-2.5 py-[7px] text-[13px]",
			on: "flex items-center gap-2 w-full text-left cursor-pointer border-none [font-family:var(--font-ui)] rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 hover:bg-surface-3 hover:text-text px-2.5 py-[7px] text-[13px] bg-accent-dim text-accent-2 font-medium",
		},
		workspaceAction:
			"flex items-center gap-2 w-full px-2.5 py-[7px] bg-transparent border-none cursor-pointer text-[13px] text-text-2 text-left rounded-lg [font-family:var(--font-ui)] transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text text-danger hover:bg-danger-dim! hover:text-danger!",
		columnRow:
			"w-full text-left bg-transparent border-none [text-transform:inherit] [letter-spacing:inherit] px-2.5 py-1.5 rounded-lg cursor-pointer text-[13px] text-text-2 flex items-center gap-1.5 transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
		fieldTypeRow: {
			off: "w-full text-left bg-transparent border-none [text-transform:inherit] [letter-spacing:inherit] px-2.5 py-1.5 rounded-lg cursor-pointer text-[13px] text-text-2 flex items-center gap-1.5 transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
			on: "w-full text-left bg-accent-dim border-none [text-transform:inherit] [letter-spacing:inherit] px-2.5 py-1.5 rounded-lg cursor-pointer text-[13px] text-accent flex items-center gap-1.5 transition-[background,color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
		},
		templateBlank:
			"flex items-center gap-3 w-full px-3 py-2.5 rounded cursor-pointer text-left transition-[background,border-color] duration-[var(--t)] ease-[var(--ease)] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 border border-border bg-surface-2 hover:bg-surface-3 data-[active]:bg-surface-3",
		templateItem:
			"flex items-center gap-3 w-full px-3 py-2.5 rounded cursor-pointer text-left transition-[background,border-color] duration-[var(--t)] ease-[var(--ease)] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 border border-transparent bg-transparent hover:bg-surface-2 hover:border-border data-[active]:bg-surface-2 data-[active]:border-border",
	},
	tab: {
		stripTab: { off: "db-strip-tab", on: "db-strip-tab is-active" },
		dbViewType: {
			off: "border-none cursor-pointer font-medium transition-[background,color,box-shadow] duration-[var(--t)] ease-[var(--ease)] whitespace-nowrap py-1 px-3 rounded-sm text-[12px] bg-transparent text-text-3 hover:text-text-2",
			on: "border-none cursor-pointer font-medium transition-[background,color,box-shadow] duration-[var(--t)] ease-[var(--ease)] whitespace-nowrap py-1 px-3 rounded-sm text-[12px] bg-accent text-white",
		},
		adminTab: { off: "admin-tab", on: "admin-tab admin-tab--active" },
		settingsTab: {
			off: "px-3 py-2 text-[13px] font-medium bg-transparent border-none border-b-2 cursor-pointer -mb-px transition-colors border-transparent text-text-3 hover:text-text-2",
			on: "px-3 py-2 text-[13px] font-medium bg-transparent border-none border-b-2 cursor-pointer -mb-px transition-colors border-accent text-text",
		},
	},
	field: {
		keyName:
			"flex-1 px-2.5 py-[7px] border border-border rounded-lg text-[12px] bg-surface-2 text-text outline-none [font-family:var(--font-mono)]",
		settingsField:
			"px-2.5 py-[7px] border border-border rounded-lg text-[12px] bg-surface-2 text-text outline-none",
		settingsFieldNarrow:
			"px-2.5 py-[7px] border border-border rounded-lg text-[12px] bg-surface-2 text-text outline-none max-w-[160px]",
		settingsSelect: "settings-select",
		pageLinkSearch:
			"border border-border rounded-lg px-2 py-[7px] text-[13px] outline-none bg-surface-2 text-text [font-family:var(--font-ui)] focus:border-accent",
		peopleSearch:
			"w-full border border-border rounded-lg px-2 py-1.5 text-[13px] outline-none bg-surface-2 text-text box-border",
		groupBy:
			"border border-border rounded px-2 py-[3px] text-[13px] bg-surface text-text cursor-pointer [font-family:var(--font-ui)]",
		calendarInput:
			"w-full border border-border rounded px-3 py-2 text-[14px] bg-surface text-text placeholder:text-text-3 outline-none focus:border-accent [font-family:var(--font-ui)]",
		filterSm:
			"w-full bg-surface border text-text font-[inherit] rounded-sm transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] outline-none placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed border-border-mid px-[7px] py-[3px] text-[12px] cursor-pointer",
		filterNumber:
			"w-full bg-surface border text-text font-[inherit] rounded-sm transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] outline-none placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed border-border-mid px-[7px] py-[3px] text-[12px] w-20",
		filterDate:
			"w-full bg-surface border text-text font-[inherit] rounded-sm transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] outline-none placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed border-border-mid px-[7px] py-[3px] text-[12px]",
		filterText:
			"w-full bg-surface border text-text font-[inherit] rounded-sm transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] outline-none placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed border-border-mid px-[7px] py-[3px] text-[12px] w-[100px]",
		filterMd:
			"w-full bg-surface border text-text font-[inherit] rounded-sm transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] outline-none placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed border-border-mid px-[11px] py-[7px] text-[13px] cursor-pointer",
		emojiSearch:
			"flex-1 px-2.5 py-1.5 border border-border rounded text-[13px] outline-none bg-surface-2 text-text placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_2px_var(--accent-dim)] transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)]",
		srOnly: "sr-only",
		inviteField:
			"flex-1 min-w-0 px-2.5 py-[7px] border border-border rounded-lg text-[12px] [font-family:var(--font-mono)] bg-surface-2 text-text outline-none",
		pageTitle:
			"[font-family:var(--font-title)] text-[2.4em] font-bold border-2 border-accent rounded-lg outline-none w-full px-2 py-1 text-text bg-surface-2 tracking-[-0.025em] leading-[1.22]",
		recordTitle:
			"[font-family:var(--font-title)] text-[24px] font-bold border-none outline-none bg-transparent w-full pt-1 pb-1.5 text-text tracking-[-0.02em] focus:border-b-2 focus:border-b-accent",
		searchInput:
			"flex-1 border-none outline-none text-[15.5px] py-1 bg-transparent text-text placeholder:text-text-3",
		memberAccess:
			"px-1.5 py-1 border border-border rounded text-[12px] bg-surface-2 text-text-2 ml-auto",
		workspaceAccess:
			"px-1.5 py-1 border border-border rounded text-[12px] bg-surface-2 text-text-2",
		pageFilter:
			"px-2.5 py-[7px] border border-border-mid rounded text-[12.5px] bg-surface outline-none text-text-sb transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)] focus:border-accent focus:shadow-[0_0_0_2px_var(--accent-dim)]",
		rowSelect: {
			off: "cursor-pointer opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100",
			on: "cursor-pointer",
		},
		viewRefDb:
			"w-full border border-border rounded px-2 py-1.5 text-[13px] bg-surface-2 text-text outline-none mb-1.5",
		viewRefView:
			"w-full border border-border rounded px-2 py-1.5 text-[13px] bg-surface-2 text-text outline-none mb-2",
		auditKey:
			"mb-2 px-2 py-1 border border-border rounded-lg text-[12px] bg-surface-2 text-text",
	},
	card: {
		auth: "auth-card",
		pdf: "block-pdf-card",
		board:
			"group bg-surface border border-border rounded py-2.5 px-3 cursor-pointer transition-[border-color,box-shadow,opacity] duration-[var(--t)] ease-[var(--ease)] relative hover:border-[var(--accent-glow)] hover:shadow-sm",
		workspace: "workspace-card",
	},
} as const;

export type Look<T extends keyof typeof looks> = keyof (typeof looks)[T];
