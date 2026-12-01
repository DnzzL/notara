import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import * as kit from "./ui/index.ts";

// Toasts live in one Provider mounted at the shell root; any component below
// it pushes with `$.send(ToastProvider, ToastMessage.Pushed(...))`.
export const ToastKind = Schema.Literals([
	"info",
	"error",
	"success",
	"warning",
]);

export const Toast = Schema.Struct({
	id: Schema.Number,
	title: Schema.String,
	description: Schema.optional(Schema.String),
	kind: ToastKind,
});
export type Toast = typeof Toast.Type;

export const ToastMessage = UiSchema.TaggedEnum({
	Pushed: {
		title: Schema.String,
		description: Schema.optional(Schema.String),
		kind: ToastKind,
	},
	Dismissed: { id: Schema.Number },
});

type ToastState = {
	readonly next: number;
	readonly toasts: ReadonlyArray<Toast>;
};

export const pushToast = (
	state: ToastState,
	title: string,
	kind: typeof ToastKind.Type,
	description?: string,
): ToastState => ({
	next: state.next + 1,
	toasts: [
		...state.toasts,
		{
			id: state.next,
			title,
			...(description === undefined ? {} : { description }),
			kind,
		},
	],
});

export const dismissToast = (state: ToastState, id: number): ToastState => ({
	...state,
	toasts: state.toasts.filter((t) => t.id !== id),
});

export const ToastProvider = Html.component({
	name: "ToastProvider",
	model: Schema.Struct({
		next: Schema.Number,
		toasts: Schema.Array(Toast),
	}),
	message: ToastMessage,
	shares: {
		value: ({ model }) => ({ toasts: model.toasts }),
		schema: Schema.Struct({ toasts: Schema.Array(Toast) }),
		receives: ["Pushed", "Dismissed"],
	},
	restore: false,
}).make({
	init: () => ({ next: 1, toasts: [] }),
	update: {
		Pushed: ($, { title, description, kind }) =>
			pushToast($.model, title, kind, description),
		Dismissed: ($, { id }) => dismissToast($.model, id),
	},
});

const DismissMessage = UiSchema.TaggedEnum({
	ClickedDismiss: { id: Schema.Number },
});

/** Reader: renders the stack and routes dismissals to the provider. */
export const Toaster = Html.component({
	name: "Toaster",
	model: Schema.Null,
	message: DismissMessage,
	reads: { toasts: ToastProvider },
}).make({
	init: () => null,
	update: ($, { id }) => $.send(ToastProvider, ToastMessage.Dismissed({ id })),
	view: (h) =>
		h.div
			.class("toast-group")
			// Ark's toast stack sits 16px from the corner, not the 20px of .toast-group.
			.style({ right: "16px", bottom: "16px" })
			.attr("role", "region")
			.attr("aria-label", "Notifications")
			.children(
				h.reads.toasts.toasts.map((t) =>
					h.div
						.key(String(t.id))
						.class(`toast toast--${t.kind}`)
						.attr("data-state", "open")
						.attr("role", t.kind === "error" ? "alert" : "status")
						.children(
							h.span.class("toast-icon").children(icon(h, t.kind)),
							h.div
								.class("toast-body")
								.children(
									h.div.class("toast-title").children(t.title),
									t.description !== undefined &&
										h.div.class("toast-description").children(t.description),
								),
							kit
								.button(h, { look: "toastClose" })

								.attr("aria-label", "Dismiss")
								.on("click", DismissMessage.ClickedDismiss({ id: t.id }))
								.children(
									h.svg
										.attrs({
											width: "12",
											height: "12",
											viewBox: "0 0 12 12",
											fill: "none",
											"aria-hidden": "true",
										})
										.children(
											h.path.attrs({
												d: "M2 2l8 8M10 2l-8 8",
												stroke: "currentColor",
												"stroke-width": "1.6",
												"stroke-linecap": "round",
											}),
										),
								),
						),
				),
			),
});

// Same 18px glyphs as the app's Toaster: tinted disc + a mark.
const ICON_MARK = {
	success: { color: "var(--success)", d: "M5.5 9.5l2.5 2.5 4.5-4.5" },
	error: { color: "var(--danger)", d: "M6 6l6 6M12 6l-6 6" },
	warning: { color: "var(--warning)", d: "M9 6v4" },
	info: { color: "var(--accent)", d: "M9 8v4" },
} as const;

const icon = <M>(h: Html.H<M>, kind: typeof ToastKind.Type) => {
	const { color, d } = ICON_MARK[kind];
	return h.svg
		.attrs({
			width: "18",
			height: "18",
			viewBox: "0 0 18 18",
			fill: "none",
			"aria-hidden": "true",
		})
		.children(
			h.circle.attrs({
				cx: "9",
				cy: "9",
				r: "9",
				fill: color,
				opacity: "0.12",
			}),
			h.path.attrs({
				d,
				stroke: color,
				"stroke-width": "1.7",
				"stroke-linecap": "round",
				"stroke-linejoin": "round",
			}),
			kind === "warning" &&
				h.circle.attrs({ cx: "9", cy: "12.5", r: "0.9", fill: color }),
			kind === "info" &&
				h.circle.attrs({ cx: "9", cy: "5.5", r: "0.9", fill: color }),
		);
};
