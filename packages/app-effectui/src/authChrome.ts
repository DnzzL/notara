import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import * as kit from "./ui/index.ts";

export const square = <M>(
	h: Html.H<M>,
	x: string,
	y: string,
	opacity: string,
) =>
	h.rect.attrs({
		x,
		y,
		width: "7",
		height: "7",
		rx: "2",
		fill: "currentColor",
		opacity,
	});

/** The Notara brand mark — same four squares as the shipping app's login. */
const brand = <M>(h: Html.H<M>) =>
	h.div.class("auth-brand").children(
		h.div.class("auth-brand-icon").children(
			h.svg
				.attrs({
					width: "20",
					height: "20",
					viewBox: "0 0 20 20",
					fill: "none",
					"aria-hidden": "true",
				})
				.children(
					square(h, "2", "2", "0.9"),
					square(h, "11", "2", "0.5"),
					square(h, "2", "11", "0.5"),
					square(h, "11", "11", "0.25"),
				),
		),
		h.span.class("auth-brand-name").children("Notara"),
	);

/** Page + card frame shared by the sign-in family (`.auth-page` / `.auth-card`). */
export const authCard = <M, R, const B extends View.Children<M, R>>(
	h: Html.H<M>,
	...body: B
) =>
	h.main
		.class("auth-page")
		.children(kit.card(h, { look: "auth" }).children(brand(h), ...body));

/** Label + control, as `Field` in packages/app (`.auth-field`). */
export const authField = <M, R>(
	h: Html.H<M>,
	id: string,
	label: string,
	input: View.Children<M, R>[number],
	accessory?: View.Children<M, R>[number],
) => {
	const lbl = h.label.attr("for", id).children(label);
	return h.div
		.class("auth-field")
		.children(
			accessory
				? h.div.class("auth-field-header").children(lbl, accessory)
				: lbl,
			input,
		);
};
