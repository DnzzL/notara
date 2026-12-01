import type { Html } from "@effect/ui/html";
import { type Look, looks } from "./looks.ts";
import { type Core, coreClass } from "./recipe.ts";

/** A recipe of one screen's own, named in `looks.ts`; `on` picks its active form. */
type Named<T extends keyof typeof looks> = {
	readonly look: Look<T>;
	readonly on?: boolean;
};
type Submit = { readonly submit?: boolean };

export type ButtonProps = (
	| (Core & { readonly look?: undefined })
	| Named<"button">
) &
	Submit;
export type MenuItemProps = Named<"menuItem">;
export type TabProps = Named<"tab">;

/** The class of a named look, in its `on` form when it has one. */
export const lookClass = <T extends keyof typeof looks>(
	table: T,
	look: Look<T>,
	on = false,
): string => {
	const entry = (
		looks[table] as unknown as Record<
			string,
			string | { readonly off: string; readonly on: string }
		>
	)[look as string] as string | { readonly off: string; readonly on: string };
	return typeof entry === "string" ? entry : on ? entry.on : entry.off;
};

/** A `<button>`; chain `.on`, `.attr`, `.children` as on any element. */
export const button = <M>(h: Html.H<M>, props: ButtonProps = {}) =>
	h.button
		.class(
			props.look === undefined
				? coreClass(props)
				: lookClass("button", props.look, props.on),
		)
		.attr("type", props.submit === true ? "submit" : "button");

/** An `<a>` painted as a button (no underline). */
export const buttonLink = <M>(h: Html.H<M>, props: Core = {}) =>
	h.a.class(`${coreClass(props)} no-underline`);

/** The look of a button on a `<span>`: a drop target that only shows what a click would add. */
export const buttonFace = <M>(h: Html.H<M>, props: Core = {}) =>
	h.span.class(coreClass(props));
