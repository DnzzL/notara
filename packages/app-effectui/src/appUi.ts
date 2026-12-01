import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { buttonClass as sharedButtonClass } from "#button-styles";
import { Toaster } from "./Toaster.ts";

// The Effect UI port reuses the app's tokens and utilities, it does not
// restyle: buttons come from the app's own recipe (components/ui/buttonStyles.ts).
// `sm`, as the app's Modal/Trash buttons.
export const buttonClass = {
	primary: sharedButtonClass({ variant: "primary", size: "sm" }),
	secondary: sharedButtonClass({ variant: "secondary", size: "sm" }),
	danger: sharedButtonClass({ variant: "danger", size: "sm" }),
	ghost: sharedButtonClass({ variant: "ghost", size: "sm" }),
} as const;

/** The app's `MenuItem` (md size), and its `active` variant. */
export const MENU_ITEM =
	"flex items-center gap-2 w-full text-left cursor-pointer bg-transparent border-none [font-family:var(--font-ui)] rounded transition-[background,color] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-50 disabled:cursor-not-allowed pointer-coarse:min-h-11 text-text-2 hover:bg-surface-3 hover:text-text px-2.5 py-[7px] text-[13px]";
// What tailwind-merge leaves: the active fill and colour replace the defaults.
export const MENU_ITEM_ACTIVE = `${MENU_ITEM.replace("bg-transparent ", "").replace("text-text-2 ", "")} bg-accent-dim text-accent-2 font-medium`;

const MODAL_SHELL =
	"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] w-full max-w-[520px] max-h-[85vh] flex flex-col overflow-hidden [animation:modal-pop_0.2s_var(--ease-spring)]";
const MODAL_HEADER =
	"flex items-center justify-between px-6 pt-[18px] pb-4 border-b border-border shrink-0";
const MODAL_TITLE = "text-[15px] font-semibold text-text tracking-[-0.01em]";
const MODAL_CLOSE =
	"bg-transparent border-none text-base cursor-pointer text-text-3 px-1.5 py-[5px] rounded-lg leading-none transition-all duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text";
const MODAL_BODY =
	"px-6 pt-5 pb-6 overflow-y-auto flex-1 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm";

/**
 * The app's `<Modal>`: scrim, shell, header with ✕, scrolling body.
 * `shell` and `body` replace the default classes whole: the app merges its
 * overrides with tailwind-merge, so pass the merged result.
 */
export const modal = <M, const B extends View.Children<M>>(
	h: Html.H<M>,
	opts: {
		readonly title: string;
		readonly onClose: M;
		readonly className?: string;
		readonly shell?: string;
		readonly body?: string;
		/** Header, title and ✕ classes, replaced whole like `shell`. */
		readonly header?: string;
		readonly titleClass?: string;
		readonly closeClass?: string;
		readonly ariaLabel?: string;
		/** `false` while an upload runs: no Escape, no ✕, no scrim click. */
		readonly dismissible?: boolean;
	},
	...body: B
) => {
	const dismissible = opts.dismissible ?? true;
	const scrim = h.div.class("absolute inset-0").attr("data-part", "scrim");
	// A native modal <dialog> painted as the app's scrim: Escape arrives as
	// `cancel`, focus is trapped and handed back, the page behind is inert.
	// "Mounted = open": the dialog closes because the parent stops rendering
	// it. The app's Modal also closes on a scrim click: the scrim is a sibling
	// under the shell, so clicks inside the shell never reach it. The page
	// behind is inert, so the toasts render in here while it is open.
	return h.dialog
		.class(
			"fixed inset-0 m-0 w-full h-full max-w-none max-h-none border-none text-inherit hidden open:flex items-center justify-center p-6 bg-scrim backdrop-blur-[6px] backdrop:bg-transparent [animation:fade-in_0.15s_var(--ease)]",
		)
		.modal(true)
		.attr("aria-label", opts.ariaLabel ?? opts.title)
		.on("cancel", opts.onClose, { preventDefault: !dismissible })
		.children(
			dismissible ? scrim.on("click", opts.onClose) : scrim,
			h.div
				.class(
					`relative ${opts.shell ?? MODAL_SHELL}${opts.className === undefined ? "" : ` ${opts.className}`}`,
				)
				.children(
					h.div.class(opts.header ?? MODAL_HEADER).children(
						h.h2.class(opts.titleClass ?? MODAL_TITLE).children(opts.title),
						h.button
							.class(opts.closeClass ?? MODAL_CLOSE)
							.attr("type", "button")
							.attr("aria-label", "Close")
							.attr("disabled", dismissible ? undefined : "")
							.on("click", opts.onClose)
							.children("✕"),
					),
					h.div.class(opts.body ?? MODAL_BODY).children(...body),
				),
			Toaster(h, { key: "modal-toaster", props: {} }),
		);
};

/** Keys a menu takes while open, like the app's useMenuKeyboard. */
export const MENU_KEYS: ReadonlySet<string> = new Set([
	"ArrowDown",
	"ArrowUp",
	"Home",
	"End",
	"Enter",
	"Escape",
]);

/** Where the cursor of a `count`-item menu goes on `key` (arrows wrap). */
export const stepMenu = (key: string, index: number, count: number) =>
	count === 0
		? 0
		: key === "ArrowDown"
			? (index + 1) % count
			: key === "ArrowUp"
				? (index - 1 + count) % count
				: key === "Home"
					? 0
					: key === "End"
						? count - 1
						: index;
