import type { Html } from "@effect/ui/html";
import { lookClass, type MenuItemProps } from "./button.ts";
import type { Look } from "./looks.ts";

/**
 * The panel of a menu: a `role="menu"` `<div>` holding its rows, kept inside
 * the viewport (`trackFloating`). `roving` gives a menu without its own cursor
 * the arrow keys.
 */
export const menu = <M>(
	h: Html.H<M>,
	props: { readonly look: Look<"menu">; readonly roving?: boolean },
) =>
	h.div
		.class(lookClass("menu", props.look))
		.attr("role", "menu")
		.attr("data-fit", "")
		.attr("data-roving", props.roving === true ? "" : undefined);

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
