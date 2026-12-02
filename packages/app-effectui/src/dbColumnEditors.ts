import { Html, HtmlCommand } from "effect/ui/html";
import { optionDot } from "./dbCells.ts";
import { ColumnMessage } from "./dbColumnCommands.ts";
import type { Field } from "./dbDomain.ts";
import { silent } from "./dbFieldShared.ts";
import * as kit from "./ui/index.ts";

const Col = ColumnMessage;

const OPTION = "application/x-notara-option";
export const COLUMN = "application/x-notara-column";
const OptionInput = Html.ref("FieldOptionInput", "input");
const FormulaInput = Html.ref("FieldFormulaInput", "textarea");
export const focusOption = HtmlCommand.focus(OptionInput, silent);
export const focusFormula = HtmlCommand.focus(FormulaInput, silent);

// OptionsEditor and FormulaEditor sit outside the header in the app:
// they don't take its mono capitals.
const plain =
	"normal-case tracking-normal font-normal [font-family:var(--font-ui)] text-left text-[13px] text-text";
export const optionsEditor = (
	h: Html.H<typeof Col.Type>,
	field: Field,
	model: { readonly optionDraft: string },
) => {
	const options = field.options ?? [];
	return h.div.class(plain).children(
		h.div
			.style({
				padding: "4px 8px",
				fontSize: "13px",
				fontWeight: "600",
				marginBottom: "4px",
			})
			.children(`Edit "${field.name}" options`),
		h.div
			.style({
				padding: "0 8px 6px",
				fontSize: "11px",
				color: "var(--text-3)",
			})
			.children("Drag to reorder — groups follow this order."),
		h.div
			.attr("role", "list")
			.attr("aria-label", "Options")
			.style({ display: "flex", flexDirection: "column", gap: "2px" })
			.children(
				options.map((opt) =>
					h.div
						.key(opt)
						.attr("role", "listitem")
						.draggable({ [OPTION]: opt })
						.dropTarget({ accepts: [OPTION], dropEffect: "move" })
						.on("drop", ({ data }) => {
							const option = data[OPTION];
							return option === undefined
								? undefined
								: Col.DroppedOption({ option, before: opt });
						})
						.style({
							display: "flex",
							alignItems: "center",
							gap: "6px",
							padding: "2px 4px",
							borderRadius: "4px",
						})
						.children(
							h.span
								.attr("title", "Drag to reorder")
								.attr("aria-hidden", "true")
								.style({
									cursor: "grab",
									color: "var(--text-3)",
									fontSize: "11px",
									lineHeight: "1",
									display: "flex",
									alignItems: "center",
									padding: "0 1px",
								})
								.children("⋮⋮"),
							h.span.style({
								display: "inline-block",
								background: optionDot(options, opt),
								borderRadius: "50%",
								width: "8px",
								height: "8px",
								flexShrink: "0",
							}),
							h.span.style({ fontSize: "13px", flex: "1" }).children(opt),
							kit
								.button(h, { look: "plain" })
								.attr("aria-label", `Remove ${opt}`)
								.on("click", Col.RemovedOption({ option: opt }))
								.style({
									background: "none",
									border: "none",
									cursor: "pointer",
									color: "var(--border-mid)",
									padding: "2px",
									fontSize: "14px",
									lineHeight: "1",
								})
								.children("×"),
						),
				),
			),
		h.div
			.style({
				display: "flex",
				alignItems: "center",
				gap: "6px",
				marginTop: "8px",
				borderTop: "1px solid var(--border)",
				paddingTop: "8px",
			})
			.children(
				h.span.style({ opacity: "0.5", fontSize: "12px" }).children("+"),
				kit
					.input(h)
					.ref(OptionInput)
					.attr("name", "new-select-option")
					.attr("placeholder", "Add option")
					.attr("aria-label", "Add option")
					.value(model.optionDraft)
					.on("input", ({ value }) => Col.ChangedOptionDraft({ value }))
					.on("keydown", ({ key }) => Col.PressedOptionKey({ key }))
					.on("blur", Col.BlurredOptionDraft())
					.style({
						flex: "1",
						border: "none",
						outline: "none",
						fontSize: "13px",
						padding: "2px 0",
					}),
			),
	);
};

export const formulaEditor = (
	h: Html.H<typeof Col.Type>,
	field: Field,
	model: { readonly formula: string },
) =>
	h.div
		.class(plain)
		.style({ minWidth: "320px" })
		.children(
			h.div
				.style({
					padding: "4px 8px",
					fontSize: "13px",
					fontWeight: "600",
					marginBottom: "8px",
				})
				.children(`Formula for "${field.name}"`),
			kit
				.textarea(h)
				.ref(FormulaInput)
				.attr("name", "formula")
				.attr("aria-label", "Formula")
				.attr("placeholder", 'e.g. prop("Price") * prop("Qty")')
				.attr("rows", "4")
				.value(model.formula)
				.on("input", ({ value }) => Col.ChangedFormula({ value }))
				.on("keydown", ({ key, meta, ctrl }) =>
					Col.PressedFormulaKey({ key, mod: meta || ctrl }),
				)
				.style({
					width: "100%",
					border: "1px solid var(--border)",
					borderRadius: "4px",
					padding: "6px 8px",
					fontSize: "12px",
					outline: "none",
					boxSizing: "border-box",
					fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
					resize: "vertical",
				}),
			h.div
				.style({
					fontSize: "10px",
					color: "var(--text-3)",
					marginTop: "4px",
					padding: "0 4px",
				})
				.children(
					"Refs: ",
					h.code.children('prop("Field Name")'),
					" · Ops: ",
					h.code.children("+ - * /"),
					" · Fns: ",
					h.code.children("if, sum, round, min, max"),
					". ",
					h.kbd.children("Cmd"),
					"+",
					h.kbd.children("Enter"),
					" to save.",
				),
			h.div
				.style({
					display: "flex",
					justifyContent: "flex-end",
					gap: "6px",
					marginTop: "8px",
				})
				.children(
					kit
						.button(h, { variant: "secondary", size: "sm" })
						.on("click", Col.ClosedMenu())
						.children("Cancel"),
					kit
						.button(h, { variant: "primary", size: "sm" })
						.on("click", Col.ClickedSaveFormula())
						.children("Save"),
				),
		);
