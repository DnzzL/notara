import { stepMenu } from "./menu.ts";

/** Gap kept between a floating panel and the viewport edge. */
export const EDGE = 8;

/** The shift that brings a panel of `size` at `at` inside a `view`-sized viewport. */
export const fitShift = (
	at: { readonly x: number; readonly y: number },
	size: { readonly w: number; readonly h: number },
	view: { readonly w: number; readonly h: number },
) => {
	const axis = (pos: number, len: number, room: number) =>
		Math.max(EDGE - pos, Math.min(0, room - EDGE - (pos + len)));
	return { dx: axis(at.x, size.w, view.w), dy: axis(at.y, size.h, view.h) };
};

/** Shifts (and caps the height of) `node` once, from where its own CSS puts it. */
export const fitInViewport = (node: HTMLElement) => {
	node.style.translate = "";
	const view = { w: window.innerWidth, h: window.innerHeight };
	// A panel taller than the viewport scrolls instead of overflowing it.
	if (node.offsetHeight > view.h - 2 * EDGE) {
		node.style.maxHeight = `${view.h - 2 * EDGE}px`;
		node.style.overflowY = "auto";
	}
	// Measured from the centre: the pop-in animation scales the box around it.
	const r = node.getBoundingClientRect();
	const size = { w: node.offsetWidth, h: node.offsetHeight };
	const { dx, dy } = fitShift(
		{ x: r.x + (r.width - size.w) / 2, y: r.y + (r.height - size.h) / 2 },
		size,
		view,
	);
	if (dx !== 0 || dy !== 0) node.style.translate = `${dx}px ${dy}px`;
};

/** Re-fits `node` when it or the window resizes; returns the stop. */
export const watchFit = (node: HTMLElement) => {
	const run = () => fitInViewport(node);
	const observer = new ResizeObserver(run);
	observer.observe(node);
	window.addEventListener("resize", run);
	node.addEventListener("animationend", run);
	run();
	return () => {
		observer.disconnect();
		window.removeEventListener("resize", run);
		node.removeEventListener("animationend", run);
	};
};

/** A floating panel opts in with `data-fit`; `data-roving` adds arrow-key focus. */
const PANEL = "[data-fit]";

/**
 * The one placement rule of every floating panel, installed once at boot (a
 * Mount per panel would be one more thing each scene must acknowledge): a panel
 * marked `data-fit` is kept inside the viewport from the moment it appears.
 * With `data-roving` (a menu with no cursor in its model) arrows, Home and End
 * move focus between its `menuitem` rows, and focus goes back to the opener
 * when it closes.
 */
export const trackFloating = () => {
	const live = new Map<
		HTMLElement,
		{ stop: () => void; opener: Element | null }
	>();
	const panelsIn = (n: Node) =>
		n instanceof HTMLElement
			? [n, ...n.querySelectorAll<HTMLElement>(PANEL)].filter((e) =>
					e.matches(PANEL),
				)
			: [];
	new MutationObserver((records) => {
		for (const r of records) {
			for (const n of r.removedNodes)
				for (const [el, p] of live)
					if (n === el || n.contains(el)) {
						p.stop();
						live.delete(el);
						// Closed with focus on a row (now gone): back to the opener.
						if (
							document.activeElement === document.body &&
							p.opener instanceof HTMLElement &&
							p.opener.isConnected
						)
							p.opener.focus();
					}
			for (const n of r.addedNodes)
				for (const el of panelsIn(n))
					if (!live.has(el))
						live.set(el, {
							stop: watchFit(el),
							opener: document.activeElement,
						});
		}
	}).observe(document.body, { childList: true, subtree: true });
	document.addEventListener("keydown", (e) => {
		if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
		// A rename box inside the menu keeps its own arrows.
		if (e.target instanceof HTMLInputElement) return;
		// Only from the menu, its opener or nowhere (body): never from an editor.
		const menu = [...live]
			.filter(
				([el, p]) =>
					el.matches("[data-roving]") &&
					(e.target === document.body ||
						e.target === p.opener ||
						el.contains(e.target as Node)),
			)
			.map(([el]) => el)
			.at(-1);
		if (menu === undefined) return;
		const rows = [
			...menu.querySelectorAll<HTMLElement>("[role=menuitem]:not([disabled])"),
		];
		const at = rows.indexOf(document.activeElement as HTMLElement);
		const next =
			at < 0
				? e.key === "ArrowUp" || e.key === "End"
					? rows.length - 1
					: 0
				: stepMenu(e.key, at, rows.length);
		e.preventDefault();
		rows[next]?.focus();
	});
};
