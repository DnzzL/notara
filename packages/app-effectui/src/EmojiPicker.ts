import { UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";
import emojiData from "emojibase-data/en/data.json" with { type: "json" };
import messages from "emojibase-data/en/messages.json" with { type: "json" };
import { MENU_KEYS, stepMenu } from "./appUi.ts";

// Same data and grouping as packages/app's EmojiPicker.
type EmojiEntry = {
	readonly label: string;
	readonly hexcode: string;
	readonly tags?: ReadonlyArray<string>;
	readonly emoji: string;
	readonly type: number;
	readonly group?: number;
};

const ALL_EMOJI = (emojiData as ReadonlyArray<EmojiEntry>).filter(
	(e) => e.type !== 0 && e.group !== undefined && e.emoji,
);

const GROUP_LABELS = new Map(messages.groups.map((g) => [g.order, g.message]));

const CATEGORIES = Array.from(new Set(ALL_EMOJI.map((e) => e.group ?? 0)))
	.sort((a, b) => a - b)
	.map((gid) => ({
		name: GROUP_LABELS.get(gid) ?? `Group ${gid}`,
		emoji: ALL_EMOJI.filter((e) => e.group === gid),
	}));

const ALL_IN_ORDER = CATEGORIES.flatMap((c) => c.emoji);

/** Emoji matching the query by label or tag; null when there is no query. */
export const searchEmoji = (query: string) => {
	const q = query.toLowerCase().trim();
	return q === ""
		? null
		: ALL_EMOJI.filter(
				(e) =>
					e.label.toLowerCase().includes(q) ||
					(e.tags ?? []).some((t) => t.toLowerCase().includes(q)),
			);
};

const shown = (query: string) => searchEmoji(query) ?? ALL_IN_ORDER;

const EMOJI_BTN =
	"text-[19px] leading-none bg-transparent border-none cursor-pointer p-[3px] rounded transition-[background] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 w-9 h-9 flex items-center justify-center data-[active]:bg-surface-3";

export const EmojiPickerMessage = UiSchema.TaggedEnum({
	ChangedQuery: { value: Schema.String },
	PressedKey: { key: Schema.String },
	ClickedEmoji: { emoji: Schema.String },
	ClickedRemove: {},
	ClickedOutside: {},
});

export const EmojiPickerEvents = UiSchema.TaggedEnum({
	/** null: remove the icon. */
	Picked: { emoji: Schema.NullOr(Schema.String) },
	RequestedClose: {},
});

/** A floating emoji grid at `top`/`left` (viewport px); closes on pick. */
export const EmojiPicker = Html.component({
	name: "EmojiPicker",
	props: Schema.Struct({ top: Schema.Number, left: Schema.Number }),
	model: Schema.Struct({ query: Schema.String, active: Schema.Number }),
	message: EmojiPickerMessage,
	events: EmojiPickerEvents,
	restore: false,
}).make({
	init: () => ({ query: "", active: 0 }),
	update: {
		ChangedQuery: ($, { value }) => $.evolve({ query: value, active: 0 }),
		PressedKey: ($, { key }) => {
			const list = shown($.model.query);
			if (key === "Escape") return $.emit(EmojiPickerEvents.RequestedClose());
			const picked = list[$.model.active];
			if (key === "Enter")
				return picked === undefined
					? $.model
					: $.emit(EmojiPickerEvents.Picked({ emoji: picked.emoji }));
			return $.evolve({ active: stepMenu(key, $.model.active, list.length) });
		},
		ClickedEmoji: ($, { emoji }) => $.emit(EmojiPickerEvents.Picked({ emoji })),
		ClickedRemove: ($) => $.emit(EmojiPickerEvents.Picked({ emoji: null })),
		ClickedOutside: ($) => $.emit(EmojiPickerEvents.RequestedClose()),
	},
	subscriptions: () => [
		HtmlSubscription.onDocument(
			"keydown",
			({ key }) =>
				MENU_KEYS.has(key) ? EmojiPickerMessage.PressedKey({ key }) : undefined,
			{ preventDefault: true, capture: true },
		),
	],
	view: (h, model) => {
		const button = (e: EmojiEntry, index: number) =>
			h.button
				.key(e.hexcode)
				.class(EMOJI_BTN)
				.attr("type", "button")
				.attr("title", e.label)
				.attr("data-active", index === model.active ? "" : undefined)
				.on("click", EmojiPickerMessage.ClickedEmoji({ emoji: e.emoji }))
				.children(e.emoji);
		const found = searchEmoji(model.query);
		let offset = 0;
		return h.div.children(
			// Catches the click outside the picker: the app closes on it.
			h.div
				.class("fixed inset-0")
				.style({ zIndex: "999" })
				.on("mousedown", EmojiPickerMessage.ClickedOutside()),
			h.div
				.class(
					"bg-surface border border-border-mid rounded-lg shadow-[var(--shadow-xl)] w-[320px] max-h-[360px] flex flex-col overflow-hidden",
				)
				.attr("role", "dialog")
				.attr("aria-label", "Choose an icon")
				.style({
					position: "fixed",
					top: `${h.props.top}px`,
					left: `${h.props.left}px`,
					zIndex: "1000",
				})
				.children(
					h.div
						.class(
							"flex items-center gap-2 px-2 pt-2 pb-1.5 border-b border-border shrink-0",
						)
						.children(
							h.input
								.attr("name", "emoji-search")
								.class(
									"flex-1 px-2.5 py-1.5 border border-border rounded text-[13px] outline-none bg-surface-2 text-text placeholder:text-text-3 focus:border-accent focus:shadow-[0_0_0_2px_var(--accent-dim)] transition-[border-color,box-shadow] duration-[var(--t)] ease-[var(--ease)]",
								)
								.attr("placeholder", "Search emoji…")
								.value(model.query)
								.on("input", ({ value }) =>
									EmojiPickerMessage.ChangedQuery({ value }),
								),
							h.button
								.class(
									"shrink-0 bg-transparent border border-border rounded text-[12px] px-2 py-1.5 cursor-pointer text-text-3 transition-[background,color,border-color] duration-[var(--t)] ease-[var(--ease)] hover:bg-surface-3 hover:text-text hover:border-border-mid leading-none",
								)
								.attr("type", "button")
								.attr("title", "Remove icon")
								.on("click", EmojiPickerMessage.ClickedRemove())
								.children("Remove"),
						),
					h.div
						.class(
							"overflow-y-auto flex-1 [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-surface-4 [&::-webkit-scrollbar-thumb]:rounded-sm",
						)
						.children(
							found === null
								? h.div.class("p-2").children(
										CATEGORIES.map((cat) => {
											const start = offset;
											offset += cat.emoji.length;
											return h.div
												.key(cat.name)
												.class("mb-1")
												.children(
													h.div
														.class(
															"text-[10px] font-semibold uppercase tracking-[0.08em] text-text-3 px-1 py-1.5",
														)
														.children(cat.name),
													h.div
														.class("grid grid-cols-8 gap-0.5")
														.children(
															cat.emoji.map((e, i) => button(e, start + i)),
														),
												);
										}),
									)
								: found.length > 0
									? h.div
											.class("grid grid-cols-8 gap-0.5 p-2")
											.children(found.map(button))
									: h.div
											.class("py-8 px-4 text-text-3 text-[13px] text-center")
											.children("No emojis found"),
						),
				),
		);
	},
});
