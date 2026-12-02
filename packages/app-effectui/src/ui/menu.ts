import { Mount } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Effect, Schema, Stream } from "effect";
import { lookClass, type MenuItemProps } from "./button.ts";
import type { Look } from "./looks.ts";
import { watchFit } from "./place.ts";

/**
 * What a menu panel does once mounted (an element takes one mount): it stays
 * inside the viewport; with `roving`, for a menu with no cursor in its model,
 * arrows, Home and End move focus between its rows, and focus goes back to the
 * opener when it closes.
 */
const MenuPanel = Mount.makeStream(
	"MenuPanel",
	{ args: { roving: Schema.Boolean } },
	(node: HTMLElement, { roving }) =>
		Stream.callback<never>(() =>
			Effect.acquireRelease(
				Effect.sync(() => {
					const unfit = watchFit(node);
					if (!roving) return unfit;
					const opener = document.activeElement as HTMLElement | null;
					const onKey = (e: KeyboardEvent) => {
						if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key))
							return;
						// A rename box inside the menu keeps its own arrows.
						if (e.target instanceof HTMLInputElement) return;
						const rows = [
							...node.querySelectorAll<HTMLElement>(
								"[role=menuitem]:not([disabled])",
							),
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
					};
					document.addEventListener("keydown", onKey);
					return () => {
						unfit();
						document.removeEventListener("keydown", onKey);
						const lost =
							document.activeElement === document.body ||
							node.contains(document.activeElement);
						if (lost && opener?.isConnected) opener.focus();
					};
				}),
				(stop) => Effect.sync(stop),
			),
		),
);

/**
 * The panel of a menu: a `role="menu"` `<div>` holding its rows, kept inside
 * the viewport. `roving` gives a menu without its own cursor the arrow keys.
 */
export const menu = <M>(
	h: Html.H<M>,
	props: { readonly look: Look<"menu">; readonly roving?: boolean },
) =>
	h.div
		.class(lookClass("menu", props.look))
		.attr("role", "menu")
		.onMount(MenuPanel({ roving: props.roving === true }));

/** A row of a menu: a `<button>` carrying the menu's type and hover. */
export const menuItem = <M>(h: Html.H<M>, props: MenuItemProps) =>
	h.button
		.class(lookClass("menuItem", props.look, props.on))
		.attr("type", "button");

/** A menu row that navigates: an `<a>`, no underline. */
export const menuLink = <M>(h: Html.H<M>, props: MenuItemProps) =>
	h.a.class(`${lookClass("menuItem", props.look, props.on)} no-underline`);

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
