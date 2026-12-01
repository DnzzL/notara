import type { Html } from "@effect/ui/html";
import { lookClass, type TabProps } from "./button.ts";

/** A tab of a tab strip; the caller sets `role`, `aria-selected` and handlers. */
export const tab = <M>(h: Html.H<M>, props: TabProps) =>
	h.button.class(lookClass("tab", props.look, props.on)).attr("type", "button");
