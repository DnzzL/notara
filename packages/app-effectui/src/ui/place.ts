import { Mount } from "@effect/ui";
import { Effect, Stream } from "effect";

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

/**
 * The one placement rule of every floating panel: after it mounts, and when it
 * or the window resizes, shift it (and cap its height) so the whole panel stays
 * inside the viewport. `translate` leaves the panel's own `transform` alone.
 */
export const FitInViewport = Mount.makeStream(
	"FitInViewport",
	{ args: {} },
	(node: HTMLElement) =>
		Stream.callback<never>(() =>
			Effect.acquireRelease(
				Effect.sync(() => watchFit(node)),
				(stop) => Effect.sync(stop),
			),
		),
);
