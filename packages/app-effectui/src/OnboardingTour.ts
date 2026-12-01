import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { capture } from "#analytics";

const TOUR_COMPLETED_KEY = "notara:tourCompleted";

type Action = {
	readonly label: string;
	readonly action: "next" | "prev" | "dismiss";
};

type Step = {
	readonly id: string;
	readonly title: string;
	readonly description: string;
	readonly actions: ReadonlyArray<Action>;
	/** A tooltip beside this element; none: a centred dialog. */
	readonly target?: {
		readonly selector: string;
		readonly side: "right" | "left";
	};
};

const NEXT_PREV: ReadonlyArray<Action> = [
	{ label: "Back", action: "prev" },
	{ label: "Next", action: "next" },
];

// packages/app's OnboardingTour steps, word for word.
export const STEPS: ReadonlyArray<Step> = [
	{
		id: "welcome",
		title: "Welcome to Notara 👋",
		description:
			"Your private, open-source Notion. Local-first, single tier, yours to keep. Quick 4-step tour?",
		actions: [
			{ label: "Skip", action: "dismiss" },
			{ label: "Show me", action: "next" },
		],
	},
	{
		id: "pages",
		target: { selector: "[data-sidebar]", side: "right" },
		title: "Pages, nested any way you like",
		description:
			"Drag to reorder, nest pages inside pages, favorite the ones you live in.",
		actions: NEXT_PREV,
	},
	{
		id: "search",
		target: { selector: "[data-search-trigger]", side: "right" },
		title: "⌘K finds anything",
		description:
			"Search every page and block content from anywhere — no mouse needed.",
		actions: NEXT_PREV,
	},
	{
		id: "new-page",
		target: { selector: "[data-new-page]", side: "right" },
		title: "Templates ready to go",
		description:
			"Start blank, or pick a template — meeting notes, project plan, weekly review.",
		actions: NEXT_PREV,
	},
	{
		id: "editor",
		target: { selector: ".editor", side: "left" },
		title: "Type / for anything",
		description:
			"Headings, to-dos, code, images, inline databases — all from the slash menu.",
		actions: [
			{ label: "Back", action: "prev" },
			{ label: "Got it", action: "next" },
		],
	},
	{
		id: "end",
		title: "You're set 🎉",
		description:
			"Open the Getting Started page in your sidebar for next steps. Retake this tour anytime from the Help menu in the sidebar.",
		actions: [{ label: "Start writing", action: "dismiss" }],
	},
];

const Rect = Schema.Struct({
	top: Schema.Number,
	left: Schema.Number,
	width: Schema.Number,
	height: Schema.Number,
});

const Outcome = Schema.Literals(["started", "completed", "skipped"]);

export const TourMessage = UiSchema.TaggedEnum({
	ClickedAction: { action: Schema.Literals(["next", "prev", "dismiss"]) },
	ClickedClose: {},
	PressedEscape: {},
	MeasuredTarget: { step: Schema.Number, rect: Schema.NullOr(Rect) },
});

export const TourEvents = UiSchema.TaggedEnum({ Ended: {} });

/** Where a step's element is on screen, or null when it isn't rendered. */
export class MeasureTarget extends Command.Service<MeasureTarget>()(
	"notara/MeasureTarget",
	{
		args: { step: Schema.Number, selector: Schema.String },
		success: TourMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ step, selector }) =>
			Effect.sync(() => {
				const r = document.querySelector(selector)?.getBoundingClientRect();
				return TourMessage.MeasuredTarget({
					step,
					rect:
						r === undefined
							? null
							: { top: r.top, left: r.left, width: r.width, height: r.height },
				});
			}),
		),
	);
}

/** The funnel events and the "done" mark packages/app records. */
export class RecordTour extends Command.Service<RecordTour>()(
	"notara/RecordTour",
	{ args: { outcome: Outcome } },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ outcome }) =>
			Effect.sync(() => {
				try {
					if (outcome === "started")
						localStorage.removeItem(TOUR_COMPLETED_KEY);
					else localStorage.setItem(TOUR_COMPLETED_KEY, "true");
				} catch {}
				capture(
					`onboarding_tour_${outcome}`,
					outcome === "started" ? { trigger: "manual" } : undefined,
				);
			}),
		),
	);
}

const measure = (step: number) => {
	const target = STEPS[step]?.target;
	return target === undefined
		? null
		: MeasureTarget.make({ step, selector: target.selector });
};

// Ark's defaults: the spotlight is the target grown by 10px, the tooltip
// sits 10px beyond it.
const SPOTLIGHT = 10;
const GUTTER = 10;

const BUTTON =
	"text-[13px] font-medium px-[14px] py-[7px] rounded-md border cursor-pointer whitespace-nowrap transition-colors";
const PRIMARY = `${BUTTON} bg-[var(--accent)] text-white border-[var(--accent)] hover:bg-[var(--accent-2)]`;
const SECONDARY = `${BUTTON} bg-surface text-[var(--text)] border-[var(--border-mid)] hover:bg-surface-2`;

/**
 * The guided tour Help starts: a dialog, four tooltips on the sidebar,
 * search, New page and the editor, then a closing dialog. Mounting starts it.
 */
export const OnboardingTourNoDeps = Html.component({
	name: "OnboardingTour",
	model: Schema.Struct({ step: Schema.Number, target: Schema.NullOr(Rect) }),
	message: TourMessage,
	events: TourEvents,
	restore: false,
}).make({
	init: ($) =>
		$.set({ step: 0, target: null }).run(
			RecordTour.make({ outcome: "started" }),
		),
	update: ($, message) => {
		const end = (outcome: "completed" | "skipped") =>
			$.emit(TourEvents.Ended()).run(RecordTour.make({ outcome }));
		const go = (step: number) => {
			const next = $.evolve({ step, target: null });
			const m = measure(step);
			return m === null ? next : next.run(m);
		};
		return TourMessage.match(message, {
			ClickedAction: ({ action }) =>
				action === "dismiss"
					? end($.model.step === STEPS.length - 1 ? "completed" : "skipped")
					: action === "prev"
						? go(Math.max($.model.step - 1, 0))
						: $.model.step === STEPS.length - 1
							? end("completed")
							: go($.model.step + 1),
			ClickedClose: () => end("skipped"),
			PressedEscape: () => end("skipped"),
			MeasuredTarget: ({ step, rect }) =>
				step === $.model.step ? $.evolve({ target: rect }) : $.model,
		});
	},
	subscriptions: () => [
		HtmlSubscription.shortcuts([
			{
				key: "Escape",
				message: TourMessage.PressedEscape(),
				whileTyping: true,
			},
		]),
	],
	view: (h, model) => {
		const step = STEPS[model.step] ?? STEPS[0];
		const tooltip = step?.target !== undefined;
		const rect = model.target;
		const spot =
			rect === null
				? null
				: {
						top: rect.top - SPOTLIGHT,
						left: rect.left - SPOTLIGHT,
						width: rect.width + 2 * SPOTLIGHT,
						height: rect.height + 2 * SPOTLIGHT,
					};
		// A tooltip waits for its target; one that isn't rendered shows centred.
		const placed =
			tooltip && spot !== null && step?.target !== undefined
				? step.target.side === "right"
					? {
							position: "fixed",
							top: `${spot.top + spot.height / 2}px`,
							left: `${spot.left + spot.width + GUTTER}px`,
							transform: "translateY(-50%)",
						}
					: {
							position: "fixed",
							top: `${spot.top + spot.height / 2}px`,
							left: `${spot.left - GUTTER}px`,
							transform: "translate(-100%, -50%)",
						}
				: null;
		return h.div.children(
			spot === null
				? h.div.class("fixed inset-0 bg-scrim").style({ zIndex: "9990" })
				: h.div.class("fixed pointer-events-none rounded-lg").style({
						zIndex: "9991",
						top: `${spot.top}px`,
						left: `${spot.left}px`,
						width: `${spot.width}px`,
						height: `${spot.height}px`,
						borderRadius: "4px",
						boxShadow: "0 0 0 2px var(--accent), 0 0 0 9999px var(--scrim)",
					}),
			h.div
				.class(
					placed === null
						? "flex pointer-events-none fixed inset-0 items-center justify-center"
						: "flex pointer-events-none",
				)
				.attr("data-type", placed === null ? "dialog" : "tooltip")
				.style({ zIndex: "9992", ...(placed ?? {}) })
				.children(
					h.div
						.class(
							`relative pointer-events-auto bg-white border border-[var(--border-mid)] rounded-lg shadow-xl w-[360px] max-w-[calc(100vw-32px)] overflow-hidden font-[var(--font-ui)]${placed === null ? " text-center" : ""}`,
						)
						.attr("role", "dialog")
						.attr("aria-label", step?.title ?? "")
						.style({ zIndex: "9993" })
						.children(
							h.div
								.class("flex items-start justify-between gap-2 px-5 pt-5")
								.children(
									h.h2
										.class(
											"text-[15px] font-semibold text-[var(--text)] leading-tight m-0",
										)
										.children(step?.title ?? ""),
									h.button
										.class(
											"bg-transparent border-none cursor-pointer text-[var(--text-3)] p-1 -mt-0.5 -mr-1 rounded shrink-0 flex items-center justify-center hover:text-[var(--text)] hover:bg-surface-3 transition-colors",
										)
										.attr("type", "button")
										.attr("aria-label", "Close tour")
										.on("click", TourMessage.ClickedClose())
										.children(
											h.svg
												.attrs({
													width: "14",
													height: "14",
													viewBox: "0 0 14 14",
													fill: "none",
												})
												.children(
													h.path.attrs({
														d: "M1 1l12 12M13 1L1 13",
														stroke: "currentColor",
														"stroke-width": "1.5",
														"stroke-linecap": "round",
													}),
												),
										),
								),
							h.p
								.class(
									"text-[13px] text-[var(--text-2)] leading-relaxed px-5 pt-2",
								)
								.children(step?.description ?? ""),
							h.div
								.class(
									"flex items-center justify-between px-5 pt-4 pb-[18px] gap-3",
								)
								.children(
									h.span
										.class("text-[12px] text-[var(--text-3)] whitespace-nowrap")
										.children(`${model.step + 1} of ${STEPS.length}`),
									h.div.class("flex items-center gap-2").children(
										(step?.actions ?? []).map((a) =>
											h.button
												.key(a.label)
												.class(a.action === "prev" ? SECONDARY : PRIMARY)
												.attr("type", "button")
												.on(
													"click",
													TourMessage.ClickedAction({ action: a.action }),
												)
												.children(a.label),
										),
									),
								),
						),
				),
		);
	},
});

export const OnboardingTour = OnboardingTourNoDeps.pipe(
	Component.provide([MeasureTarget.layer, RecordTour.layer]),
);
