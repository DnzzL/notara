import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Toaster } from "../Toaster.ts";

const SHELL =
	"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] w-full max-w-[520px] max-h-[85vh] flex flex-col overflow-hidden [animation:modal-pop_0.2s_var(--ease-spring)]";
const HEADER =
	"flex items-center justify-between px-6 pt-[18px] pb-4 border-b border-border shrink-0";
const TITLE = "text-[15px] font-semibold text-text tracking-[-0.01em]";
const CLOSE =
	"bg-transparent border-none text-base cursor-pointer text-text-3 px-1.5 py-[5px] rounded-lg leading-none transition-all duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text";
const BODY =
	"px-6 pt-5 pb-6 overflow-y-auto flex-1 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm";

/**
 * The frames a modal comes in. `default` is the app's `<Modal>`; `import`
 * and `picker` are the two screens that restyle it. `wide` is what the app
 * passes as `className: "max-w-[560px]"`.
 */
export const modalLooks = {
	default: {
		shell: SHELL,
		header: HEADER,
		title: TITLE,
		close: CLOSE,
		body: BODY,
		wide: `${SHELL} max-w-[560px]`,
	},
	import: {
		shell:
			"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] w-[480px] max-w-full overflow-hidden [animation:modal-pop_0.18s_var(--ease-spring)]",
		body: "p-5",
		header:
			"flex items-center justify-between px-5 py-4 border-b border-border",
		title: "text-[15px] font-semibold text-text",
		close:
			"bg-transparent border-none text-[17px] cursor-pointer text-text-3 p-1.5 rounded transition-[all] duration-[var(--t)] ease-[var(--ease)] disabled:opacity-35 disabled:cursor-default hover:bg-surface-3 hover:text-text",
		wide: "",
	},
	calendar: {
		shell:
			"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] w-[380px] max-w-full overflow-hidden [animation:modal-pop_0.18s_var(--ease-spring)]",
		body: "p-5 flex flex-col gap-4",
		header:
			"flex items-center justify-between px-5 py-4 border-b border-border",
		title: "text-[15px] font-semibold text-text",
		close:
			"bg-transparent border-none text-[17px] cursor-pointer text-text-3 p-1.5 rounded transition-[all] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text",
		wide: "",
	},
	picker: {
		shell:
			"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] max-h-[85vh] flex flex-col overflow-hidden [animation:modal-pop_0.2s_var(--ease-spring)] w-[480px] max-w-[calc(100vw-32px)]",
		body: "px-6 pt-5 overflow-y-auto flex-1 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm flex flex-col gap-1.5 pb-2",
		header: HEADER,
		title: TITLE,
		close: CLOSE,
		wide: "",
	},
} as const;

type ModalOpts<M> = {
	readonly title: string;
	readonly onClose: M;
	readonly look?: keyof typeof modalLooks;
	/** The default frame, 560px wide. */
	readonly wide?: boolean;
	readonly ariaLabel?: string;
	/** `false` while an upload runs: no Escape, no ✕, no scrim click. */
	readonly dismissible?: boolean;
};

const frame = <
	M,
	const B extends View.Children<M>,
	const X extends View.Children<M>,
>(
	h: Html.H<M>,
	opts: ModalOpts<M>,
	toaster: X,
	body: B,
) => {
	const dismissible = opts.dismissible ?? true;
	const look = modalLooks[opts.look ?? "default"];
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
					`relative ${opts.wide === true ? look.wide || look.shell : look.shell}`,
				)
				.children(
					h.div.class(look.header).children(
						h.h2.class(look.title).children(opts.title),
						h.button
							.class(look.close)
							.attr("type", "button")
							.attr("aria-label", "Close")
							.attr("disabled", dismissible ? undefined : "")
							.on("click", opts.onClose)
							.children("✕"),
					),
					h.div.class(look.body).children(...body),
				),
			...toaster,
		);
};

/**
 * The app's `<Modal>`: scrim, shell, header with ✕, scrolling body.
 */
export const modal = <M, const B extends View.Children<M>>(
	h: Html.H<M>,
	opts: ModalOpts<M>,
	...body: B
) => frame(h, opts, [Toaster(h, { key: "modal-toaster", props: {} })], body);

/**
 * A modal without its Toaster, where the dialog closes on submit so a failed
 * write toasts on the page, and the screen needs no ToastProvider of its own.
 */
export const quietModal = <M, const B extends View.Children<M>>(
	h: Html.H<M>,
	opts: ModalOpts<M>,
	...body: B
) => frame(h, opts, [], body);

const SHEET_SCRIM =
	"fixed inset-0 m-0 w-full h-full max-w-none max-h-none border-none p-0 text-inherit hidden open:flex justify-end bg-scrim backdrop-blur-[4px] backdrop:bg-transparent [animation:fade-in_0.14s_var(--ease)]";
const SHEET =
	"relative w-[min(520px,90vw)] h-full bg-surface border-l border-border-mid shadow-[var(--shadow-xl)] flex flex-col px-7 pb-7 pt-[18px] overflow-y-auto [animation:slide-from-right_0.18s_var(--ease-spring)] [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm";

/** The frames of `sheet`, listed for the CSS guard. */
export const sheetLooks = { scrim: SHEET_SCRIM, sheet: SHEET } as const;

/**
 * A modal side sheet: a native `<dialog>` with the page inert behind it, the
 * sheet itself focused, not its ✕. The caller brings the header and body.
 */
export const sheet = <M, const B extends ReadonlyArray<View.Input<M>>>(
	h: Html.H<M>,
	opts: { readonly ariaLabel: string; readonly onClose: M },
	...body: B
) =>
	h.dialog
		.class(SHEET_SCRIM)
		.modal(true)
		.attr("aria-label", opts.ariaLabel)
		.on("cancel", opts.onClose)
		.children(
			h.div.class("absolute inset-0").on("click", opts.onClose),
			h.aside
				// Inline: the app's unlayered :focus-visible outline beats a utility.
				.attr("tabindex", "-1")
				.attr("autofocus", "")
				.style({ outline: "none" })
				.class(SHEET)
				.children(...body),
		);
