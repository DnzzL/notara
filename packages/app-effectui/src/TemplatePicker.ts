import { Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { MENU_KEYS, modal, stepMenu } from "./appUi.ts";
import { Templates } from "./shellQueries.ts";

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

const ITEM =
	"flex items-center gap-3 w-full px-3 py-2.5 rounded cursor-pointer text-left transition-[background,border-color] duration-[var(--t)] ease-[var(--ease)] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2";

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
				active: stepMenu(key, $.model.active, 1 + templates.length),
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
				MENU_KEYS.has(key)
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
			variant: string,
		) =>
			h.button
				.key(templateId ?? "blank")
				.class(`${ITEM} ${variant}`)
				.attr("type", "button")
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
		return modal(
			h,
			{
				title: "New page",
				ariaLabel: "Choose a template",
				onClose: TemplatePickerMessage.ClickedClose(),
				shell:
					"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] max-h-[85vh] flex flex-col overflow-hidden [animation:modal-pop_0.2s_var(--ease-spring)] w-[480px] max-w-[calc(100vw-32px)]",
				body: "px-6 pt-5 overflow-y-auto flex-1 [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm flex flex-col gap-1.5 pb-2",
			},
			item(
				0,
				null,
				"📄",
				"Blank page",
				"Start from scratch",
				"border border-border bg-surface-2 hover:bg-surface-3 data-[active]:bg-surface-3",
			),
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
							item(
								i + 1,
								t.id,
								t.icon,
								t.title,
								t.description,
								"border border-transparent bg-transparent hover:bg-surface-2 hover:border-border data-[active]:bg-surface-2 data-[active]:border-border",
							),
						),
					),
		);
	},
});

export const TemplatePicker = TemplatePickerNoDeps.pipe(
	Component.provide(Templates.layer),
);
