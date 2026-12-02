import { Effect } from "effect";
import { Component } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

export const silent = () => Component.noop;

export const done = <M>(ok: M, failed: (reason: string) => M) =>
	Effect.match({
		onSuccess: () => ok,
		onFailure: (e: { readonly message: string }) => failed(e.message),
	});

export const NameInput = Html.ref("FieldNameInput", "input");
export const focusName = HtmlCommand.focus(NameInput, silent);
