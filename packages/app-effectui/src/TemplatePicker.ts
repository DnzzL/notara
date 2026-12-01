import { Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Templates } from "./shellQueries.ts";
import * as kit from "./ui/index.ts";

export const TemplatePickerMessage = UiSchema.TaggedEnum({
	PressedKey: { key: Schema.String },
	HoveredItem: { index: Schema.Number },
	ClickedItem: { templateId: Schema.NullOr(Schema.String) },
	ClickedClose: {},
});

export const TemplatePickerEvents = UiSchema.TaggedEnum({
	/** null: a blank page. */
	Picked: { templateId: Schema.NullOr(Schema.String) },
	RequestedClose: {},
});

/** "New page": blank, or one of the server's templates. */
export const TemplatePickerNoDeps = Html.component({
	name: "TemplatePicker",
	props: Schema.Struct({ workspaceId: Schema.String }),
	model: Schema.Struct({ active: Schema.Number }),
	message: TemplatePickerMessage,
	events: TemplatePickerEvents,
	restore: false,
	queries: {
		templates: {
			query: Templates,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: () => ({ active: 0 }),
	update: {
		PressedKey: ($, { key }) => {
			const templates = AsyncResult.isSuccess($.queries.templates)
				? $.queries.templates.value
				: [];
			if (key === "Escape")
				return $.emit(TemplatePickerEvents.RequestedClose());
			if (key === "Enter")
				return $.emit(
					TemplatePickerEvents.Picked({
						templateId: templates[$.model.active - 1]?.id ?? null,
					}),
				);
			return $.evolve({
				active: kit.stepMenu(key, $.model.active, 1 + templates.length),
			});
		},
		HoveredItem: ($, { index }) => $.evolve({ active: index }),
		ClickedItem: ($, { templateId }) =>
			$.emit(TemplatePickerEvents.Picked({ templateId })),
		ClickedClose: ($) => $.emit(TemplatePickerEvents.RequestedClose()),
	},
	subscriptions: () => [
		HtmlSubscription.onDocument(
			"keydown",
			({ key }) =>
				kit.MENU_KEYS.has(key)
					? TemplatePickerMessage.PressedKey({ key })
					: undefined,
			{ preventDefault: true, capture: true },
		),
	],
	view: (h, model) => {
		const item = (
			index: number,
			templateId: string | null,
			icon: string,
			title: string,
			description: string,
			look: "templateBlank" | "templateItem",
		) =>
			kit
				.menuItem(h, { look })
				.key(templateId ?? "blank")
				.attr("data-active", index === model.active ? "" : undefined)
				.on("click", TemplatePickerMessage.ClickedItem({ templateId }))
				.on("mouseenter", TemplatePickerMessage.HoveredItem({ index }))
				.children(
					h.span.class("text-[22px] shrink-0 w-8 text-center").children(icon),
					h.div
						.class("flex flex-col gap-px min-w-0")
						.children(
							h.strong
								.class("text-[13.5px] font-semibold text-text")
								.children(title),
							h.span
								.class(
									"text-[12px] text-text-3 whitespace-nowrap overflow-hidden text-ellipsis",
								)
								.children(description),
						),
				);
		const templates = AsyncResult.isSuccess(h.queries.templates)
			? h.queries.templates.value
			: [];
		return kit.modal(
			h,
			{
				title: "New page",
				ariaLabel: "Choose a template",
				onClose: TemplatePickerMessage.ClickedClose(),
				look: "picker",
			},
			item(0, null, "📄", "Blank page", "Start from scratch", "templateBlank"),
			templates.length > 0 &&
				h.div
					.class(
						"text-[11px] font-semibold uppercase tracking-[0.07em] text-text-3 pt-2.5 pb-1",
					)
					.children("Start from a template"),
			templates.length > 0 &&
				h.div
					.class("flex flex-col gap-1")
					.children(
						templates.map((t, i) =>
							item(i + 1, t.id, t.icon, t.title, t.description, "templateItem"),
						),
					),
		);
	},
});

export const TemplatePicker = TemplatePickerNoDeps.pipe(
	Component.provide(Templates.layer),
);
