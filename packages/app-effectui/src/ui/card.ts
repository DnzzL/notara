import type { Html } from "@effect/ui/html";
import { lookClass } from "./button.ts";
import type { Look } from "./looks.ts";

type CardProps = { readonly look: Look<"card"> };

/** A framed block: a sign-in card, a PDF file, a board card. */
export const card = <M>(h: Html.H<M>, props: CardProps) =>
	h.div.class(lookClass("card", props.look));

/** A framed block that navigates. */
export const cardLink = <M>(h: Html.H<M>, props: CardProps) =>
	h.a.class(lookClass("card", props.look));

/** A framed list row. */
export const cardItem = <M>(h: Html.H<M>, props: CardProps) =>
	h.li.class(lookClass("card", props.look));
