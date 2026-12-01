import type { Html } from "@effect/ui/html";
import { lookClass } from "./button.ts";
import type { Look } from "./looks.ts";

type FieldProps = { readonly look?: Look<"field">; readonly on?: boolean };

const classOf = ({ look, on }: FieldProps) =>
	look === undefined ? undefined : lookClass("field", look, on);

/** An `<input>`; a bare one takes the browser's look and the global stylesheet. */
export const input = <M>(h: Html.H<M>, props: FieldProps = {}) =>
	h.input.class(classOf(props));
export const textarea = <M>(h: Html.H<M>, props: FieldProps = {}) =>
	h.textarea.class(classOf(props));
export const select = <M>(h: Html.H<M>, props: FieldProps = {}) =>
	h.select.class(classOf(props));
