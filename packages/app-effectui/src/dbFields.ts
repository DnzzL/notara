import { Command, Component, UiSchema, type View } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { FIELD_TYPE_SPECS, fieldTypeSpec } from "@notara/shared";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { buttonClass } from "./appUi.ts";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
	type ViewState,
} from "./DatabaseProvider.ts";
import { DbApi } from "./DbApi.ts";
import { optionDot } from "./dbCells.ts";
import {
	DatabaseSummary,
	DatabasesTag,
	Field,
	FieldPatch,
	fieldGlyph,
	fieldWidth,
	NewField,
	RecordsTag,
} from "./dbDomain.ts";
import { popoverClass, popoverStyle } from "./dbEditors.ts";
import { AllDatabases } from "./dbQueries.ts";
import { INHERIT_FONT, popoverBox, ui } from "./dbUi.ts";
import { WorkspacePages } from "./queries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";

// The table header's property controls: packages/app's ColumnHeader menu
// (FieldComponents.tsx) and its "+" AddFieldPopover. Each property is a
// field row on the server; every write refreshes the database's contents.

const silent = () => Component.noop;

const done = <M>(ok: M, failed: (reason: string) => M) =>
	Effect.match({
		onSuccess: () => ok,
		onFailure: (e: { readonly message: string }) => failed(e.message),
	});

/** packages/app's header click: none → ascending → descending → none. */
export const cycleSort = (
	sorts: ViewState["sorts"],
	fieldId: string,
	shift: boolean,
): ReadonlyArray<typeof DatabaseProviderMessage.Type> => {
	const index = sorts.findIndex((s) => s.fieldId === fieldId);
	const existing = sorts[index];
	if (existing !== undefined)
		return existing.direction === "asc"
			? [
					DatabaseProviderMessage.ChangedSort({
						index,
						sort: { ...existing, direction: "desc" },
					}),
				]
			: [DatabaseProviderMessage.RemovedSort({ index })];
	// Without Shift the column's sort replaces the others.
	const cleared = shift
		? []
		: sorts
				.map((_, i) => DatabaseProviderMessage.RemovedSort({ index: i }))
				.reverse();
	return [
		...cleared,
		DatabaseProviderMessage.AddedSort({ sort: { fieldId, direction: "asc" } }),
	];
};

// ── Column header ────────────────────────────────────────────────────────────

export const ColumnMessage = UiSchema.TaggedEnum({
	ClickedLabel: { shift: Schema.Boolean },
	ClickedMenu: {},
	ClosedMenu: {},
	ClickedType: {},
	PickedType: { type: Schema.String },
	ClickedSort: { direction: Schema.Literals(["asc", "desc"]) },
	ClickedFilter: {},
	ClickedDuplicate: {},
	ClickedEditOptions: {},
	ChangedOptionDraft: { value: Schema.String },
	PressedOptionKey: { key: Schema.String },
	BlurredOptionDraft: {},
	RemovedOption: { option: Schema.String },
	DroppedOption: { option: Schema.String, before: Schema.String },
	ClickedEditFormula: {},
	ChangedFormula: { value: Schema.String },
	PressedFormulaKey: { key: Schema.String, mod: Schema.Boolean },
	ClickedSaveFormula: {},
	ClickedRename: {},
	ChangedName: { value: Schema.String },
	PressedNameKey: { key: Schema.String },
	BlurredName: {},
	ClickedDelete: {},
	StartedDrag: {},
	EndedDrag: {},
	DroppedColumn: { column: Schema.String },
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Col = ColumnMessage;

const colDone = done<typeof Col.Type>(Col.SucceededWrite(), (reason) =>
	Col.FailedWrite({ reason }),
);

export class UpdateField extends Command.Service<UpdateField>()(
	"notara/UpdateField",
	{
		args: {
			workspaceId: Schema.String,
			fieldId: Schema.String,
			patch: FieldPatch,
		},
		success: ColumnMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, fieldId, patch }) =>
				api.updateField(workspaceId, fieldId, patch).pipe(colDone);
		}),
	);
}

export class DeleteField extends Command.Service<DeleteField>()(
	"notara/DeleteField",
	{
		args: { workspaceId: Schema.String, fieldId: Schema.String },
		success: ColumnMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, fieldId }) =>
				api.deleteField(workspaceId, fieldId).pipe(colDone);
		}),
	);
}

export class ReorderFields extends Command.Service<ReorderFields>()(
	"notara/ReorderFields",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			fieldIds: Schema.Array(Schema.String),
		},
		success: ColumnMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, fieldIds }) =>
				api.reorderFields(workspaceId, databaseId, fieldIds).pipe(colDone);
		}),
	);
}

export class DuplicateField extends Command.Service<DuplicateField>()(
	"notara/DuplicateField",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			field: NewField,
		},
		success: ColumnMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, field }) =>
				api.createField(workspaceId, databaseId, field).pipe(colDone);
		}),
	);
}

const NameInput = Html.ref("FieldNameInput", "input");
const focusName = HtmlCommand.focus(NameInput, silent);

const Mode = Schema.Literals([
	"closed",
	"menu",
	"type",
	"rename",
	"options",
	"formula",
]);

/** OptionsEditor's drop: `option` moves in front of `before`. */
export const moveBefore = (
	options: ReadonlyArray<string>,
	option: string,
	before: string,
): ReadonlyArray<string> => {
	if (option === before || !options.includes(before)) return options;
	const rest = options.filter((o) => o !== option);
	const at = rest.indexOf(before);
	return [...rest.slice(0, at), option, ...rest.slice(at)];
};

/** packages/app's drag end: `column` takes the place of `over`, the others shift. */
export const moveColumn = (
	order: ReadonlyArray<string>,
	column: string,
	over: string,
): ReadonlyArray<string> => {
	const from = order.indexOf(column);
	const to = order.indexOf(over);
	if (from < 0 || to < 0 || from === to) return order;
	const next = order.filter((id) => id !== column);
	return [...next.slice(0, to), column, ...next.slice(to)];
};

const OPTION = "application/x-notara-option";
const COLUMN = "application/x-notara-column";
const OptionInput = Html.ref("FieldOptionInput", "input");
const FormulaInput = Html.ref("FieldFormulaInput", "textarea");
const focusOption = HtmlCommand.focus(OptionInput, silent);
const focusFormula = HtmlCommand.focus(FormulaInput, silent);

export const ColumnHeaderNoDeps = Html.component({
	name: "ColumnHeader",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
		field: Field,
		/** Every field id of the database, in order: what a drop reorders. */
		order: Schema.Array(Schema.String),
	}),
	model: Schema.Struct({
		dragging: Schema.Boolean,
		mode: Mode,
		name: Schema.String,
		optionDraft: Schema.String,
		formula: Schema.String,
	}),
	message: ColumnMessage,
	reads: {
		provider: DatabaseProvider,
		toasts: { owner: ToastProvider, optional: true },
	},
	restore: false,
}).make({
	init: () => ({
		dragging: false,
		mode: "closed" as const,
		name: "",
		optionDraft: "",
		formula: "",
	}),
	update: ($, message) => {
		const { workspaceId, database, field } = $.props;
		const closed = $.evolve({ mode: "closed" });
		const setOptions = (options: ReadonlyArray<string>) =>
			UpdateField.make({
				workspaceId,
				fieldId: field.id,
				patch: { options: options.length === 0 ? null : options },
			});
		const addOption = () => {
			const option = $.model.optionDraft.trim();
			const options = field.options ?? [];
			return option === "" || options.includes(option)
				? $.model
				: $.evolve({ optionDraft: "" }).run(setOptions([...options, option]));
		};
		const saveFormula = () =>
			closed.run(
				UpdateField.make({
					workspaceId,
					fieldId: field.id,
					patch: { formula: $.model.formula.trim() || null },
				}),
			);
		const rename = () => {
			const name = $.model.name.trim();
			return name === "" || name === field.name
				? closed
				: closed.run(
						UpdateField.make({
							workspaceId,
							fieldId: field.id,
							patch: { name },
						}),
					);
		};
		return Col.match(message, {
			ClickedLabel: ({ shift }) => {
				const [first, ...rest] = cycleSort(
					$.reads.provider.sorts,
					field.id,
					shift,
				);
				let next = $.send(DatabaseProvider, first!);
				for (const m of rest) next = next.send(DatabaseProvider, m);
				return next;
			},
			ClickedMenu: () =>
				$.evolve({ mode: $.model.mode === "closed" ? "menu" : "closed" }),
			ClosedMenu: () =>
				// Leaving the rename box saves it, as the app's onBlur does.
				$.model.mode === "rename" ? rename() : closed,
			ClickedType: () => $.evolve({ mode: "type" }),
			PickedType: ({ type }) =>
				type === field.type
					? closed
					: closed.run(
							UpdateField.make({
								workspaceId,
								fieldId: field.id,
								patch: { type },
							}),
						),
			ClickedSort: ({ direction }) =>
				closed.send(
					DatabaseProvider,
					DatabaseProviderMessage.AddedSort({
						sort: { fieldId: field.id, direction },
					}),
				),
			ClickedFilter: () =>
				closed.send(
					DatabaseProvider,
					DatabaseProviderMessage.AddedFilter({
						filter: { fieldId: field.id, operator: "contains", value: "" },
					}),
				),
			ClickedDuplicate: () =>
				closed.run(
					DuplicateField.make({
						workspaceId,
						databaseId: database.id,
						field: {
							name: `${field.name} (copy)`,
							type: field.type,
							options: field.options,
							relationTargetDbId: field.relationTargetDbId,
							formula: field.formula,
						},
					}),
				),
			ClickedEditOptions: () =>
				$.evolve({ mode: "options", optionDraft: "" }).run(focusOption),
			ChangedOptionDraft: ({ value }) => $.evolve({ optionDraft: value }),
			PressedOptionKey: ({ key }) =>
				key === "Enter" ? addOption() : key === "Escape" ? closed : $.model,
			// The app's add box saves on blur too.
			BlurredOptionDraft: () => addOption(),
			RemovedOption: ({ option }) =>
				$.run(setOptions((field.options ?? []).filter((o) => o !== option))),
			DroppedOption: ({ option, before }) => {
				const options = field.options ?? [];
				const next = moveBefore(options, option, before);
				return next === options ? $.model : $.run(setOptions(next));
			},
			ClickedEditFormula: () =>
				$.evolve({ mode: "formula", formula: field.formula ?? "" }).run(
					focusFormula,
				),
			ChangedFormula: ({ value }) => $.evolve({ formula: value }),
			PressedFormulaKey: ({ key, mod }) =>
				key === "Enter" && mod
					? saveFormula()
					: key === "Escape"
						? closed
						: $.model,
			ClickedSaveFormula: () => saveFormula(),
			ClickedRename: () =>
				$.evolve({ mode: "rename", name: field.name }).run(focusName),
			ChangedName: ({ value }) => $.evolve({ name: value }),
			PressedNameKey: ({ key }) =>
				key === "Enter" ? rename() : key === "Escape" ? closed : $.model,
			BlurredName: () => ($.model.mode === "rename" ? rename() : $.model),
			ClickedDelete: () =>
				closed.run(DeleteField.make({ workspaceId, fieldId: field.id })),
			StartedDrag: () => $.evolve({ dragging: true }),
			EndedDrag: () => $.evolve({ dragging: false }),
			DroppedColumn: ({ column }) => {
				const fieldIds = moveColumn($.props.order, column, field.id);
				const dropped = $.evolve({ dragging: false });
				return fieldIds === $.props.order
					? dropped
					: dropped.run(
							ReorderFields.make({
								workspaceId,
								databaseId: database.id,
								fieldIds,
							}),
						);
			},
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't change the property: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const { field } = h.props;
		const { sorts } = h.reads.provider;
		const sortIndex = sorts.findIndex((s) => s.fieldId === field.id);
		const sort = sorts[sortIndex];
		const width = fieldWidth(field.type);
		const spec = fieldTypeSpec(field.type);
		const anchor = `--col-${field.id}`;
		const item = (
			message: typeof Col.Type,
			...label: View.Children<typeof Col.Type, never>
		) =>
			h.button
				.attr("type", "button")
				.attr("role", "menuitem")
				.class(ui.menuRow)
				.style(INHERIT_FONT)
				.on("click", message)
				.children(...label);
		const divider = h.div
			.attr("role", "separator")
			.style({ borderTop: "1px solid var(--border)", margin: "4px 0" });
		const dim = (glyph: string) =>
			h.span.style({ opacity: "0.5" }).children(glyph);

		const options = field.options ?? [];
		// OptionsEditor and FormulaEditor sit outside the header in the app:
		// they don't take its mono capitals.
		const plain =
			"normal-case tracking-normal font-normal [font-family:var(--font-ui)] text-left text-[13px] text-text";
		const optionsEditor = () =>
			h.div.class(plain).children(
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
									h.button
										.attr("type", "button")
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
						h.input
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
		const formulaEditor = () =>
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
					h.textarea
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
							h.button
								.attr("type", "button")
								.class(buttonClass.secondary)
								.on("click", Col.ClosedMenu())
								.children("Cancel"),
							h.button
								.attr("type", "button")
								.class(buttonClass.primary)
								.on("click", Col.ClickedSaveFormula())
								.children("Save"),
						),
				);

		const body =
			model.mode === "options"
				? optionsEditor()
				: model.mode === "formula"
					? formulaEditor()
					: model.mode === "rename"
						? h.div.style({ padding: "4px" }).children(
								h.input
									.ref(NameInput)
									.attr("name", "field-rename")
									.attr("aria-label", "Property name")
									.value(model.name)
									.on("input", ({ value }) => Col.ChangedName({ value }))
									.on("keydown", ({ key }) => Col.PressedNameKey({ key }))
									.on("blur", Col.BlurredName())
									.style({
										width: "100%",
										border: "1px solid var(--accent)",
										borderRadius: "4px",
										padding: "4px 8px",
										fontSize: "13px",
										outline: "none",
									}),
							)
						: model.mode === "type"
							? h.div
									.attr("role", "menu")
									.attr("aria-label", "Change type to")
									.children(
										h.div
											.style({
												padding: "4px 8px",
												fontSize: "11px",
												color: "var(--text-3)",
												marginBottom: "4px",
												fontWeight: "500",
											})
											.children("CHANGE TYPE TO"),
										FIELD_TYPE_SPECS.map((ft) =>
											h.button
												.key(ft.type)
												.attr("type", "button")
												.attr("role", "menuitemradio")
												.attr(
													"aria-checked",
													ft.type === field.type ? "true" : "false",
												)
												.class(
													ft.type === field.type
														? ui.menuRowActive
														: ui.menuRow,
												)
												.style(INHERIT_FONT)
												.on("click", Col.PickedType({ type: ft.type }))
												.children(
													h.span
														.style({
															display: "inline-block",
															width: "20px",
															textAlign: "center",
															opacity: "0.6",
														})
														.children(ft.icon),
													h.span.children(ft.label),
													ft.type === field.type &&
														h.span
															.style({
																marginLeft: "auto",
																color: "var(--accent)",
															})
															.children("✓"),
												),
										),
									)
							: h.div
									.attr("role", "menu")
									.attr("aria-label", field.name)
									.children(
										item(
											Col.ClickedType(),
											dim(spec.icon),
											h.span.children(spec.label),
											h.span
												.style({
													marginLeft: "auto",
													fontSize: "10px",
													opacity: "0.5",
												})
												.children("▶"),
										).attr("title", "Change type"),
										divider.key("d1"),
										item(
											Col.ClickedSort({ direction: "asc" }),
											dim("↑"),
											" Sort ascending",
										),
										item(
											Col.ClickedSort({ direction: "desc" }),
											dim("↓"),
											" Sort descending",
										),
										item(
											Col.ClickedFilter(),
											dim("⚲"),
											" Filter by this property",
										),
										divider.key("d2"),
										(field.type === "select" || field.type === "multiSelect") &&
											item(Col.ClickedEditOptions(), "Edit options"),
										field.type === "formula" &&
											item(Col.ClickedEditFormula(), "Edit formula"),
										item(Col.ClickedDuplicate(), "Duplicate"),
										item(Col.ClickedRename(), "Rename"),
										item(Col.ClickedDelete(), "Delete").class(
											`${ui.menuRow.replace("text-text-2 ", "")} text-danger hover:bg-danger-dim! hover:text-danger!`,
										),
									);

		return h.th
			.class(ui.fieldTh)
			.attr("data-field-id", field.id)
			.dropTarget({ accepts: [COLUMN], dropEffect: "move" })
			.on("drop", ({ data }) => {
				const column = data[COLUMN];
				return column === undefined ? undefined : Col.DroppedColumn({ column });
			})
			.style({
				minWidth: `${width}px`,
				width: `${width}px`,
				opacity: model.dragging ? "0.4" : "1",
			})
			.children(
				h.span
					.draggable({ [COLUMN]: field.id })
					.on("dragstart", Col.StartedDrag())
					.on("dragend", Col.EndedDrag())
					.class("touch-none select-none hover:text-text!")
					.attr("title", "Drag to reorder")
					.style({
						cursor: "grab",
						position: "absolute",
						left: "0",
						top: "50%",
						transform: "translateY(-50%)",
						padding: "4px 3px",
						fontSize: "14px",
						lineHeight: "1",
						color: "var(--text-3)",
					})
					.children("⋮⋮"),
				h.div
					.class(ui.thLabel)
					.style({ anchorName: anchor })
					.children(
						h.button
							.attr("type", "button")
							.class(
								"contents bg-transparent border-none p-0 cursor-pointer [text-transform:inherit] [letter-spacing:inherit] text-inherit",
							)
							.style(INHERIT_FONT)
							.attr("title", "Sort")
							.on("click", ({ shift }) => Col.ClickedLabel({ shift }))
							.children(
								h.span
									.class("db-type-glyph")
									.style({
										opacity: "0.5",
										fontSize: "11px",
										marginRight: "4px",
										width: "16px",
										textAlign: "center",
									})
									.children(fieldGlyph(field.type)),
								h.span
									.style({
										fontWeight: "500",
										overflow: "hidden",
										textOverflow: "ellipsis",
									})
									.children(field.name),
								sort !== undefined &&
									h.span
										.style({
											fontSize: "11px",
											opacity: "0.7",
											marginLeft: "4px",
											color: "var(--accent)",
											fontWeight: "600",
										})
										.children(
											sort.direction === "asc" ? "↑" : "↓",
											sorts.length > 1 &&
												h.sub
													.style({ fontSize: "9px" })
													.children(String(sortIndex + 1)),
										),
							),
						h.button
							.attr("type", "button")
							.attr("aria-label", `${field.name} menu`)
							.attr("aria-haspopup", "menu")
							.attr("aria-expanded", model.mode === "closed" ? "false" : "true")
							.class(
								"bg-transparent border-none text-inherit [letter-spacing:inherit] text-[10px] opacity-0 transition-opacity duration-[150ms] ml-auto px-1 cursor-pointer group-hover/th:opacity-50! focus-visible:opacity-50",
							)
							.on("click", Col.ClickedMenu())
							.children("▼"),
					),
				model.mode !== "closed" &&
					h.div
						.popover("auto", true)
						.on("toggle", ({ newState }) =>
							newState === "closed" ? Col.ClosedMenu() : undefined,
						)
						.class(popoverClass(false, ""))
						.style({
							...popoverStyle(false, anchor, "200px", "8px"),
							...popoverBox,
						})
						.children(body),
			);
	},
});

export const ColumnHeader = ColumnHeaderNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			UpdateField.layer,
			DeleteField.layer,
			DuplicateField.layer,
			ReorderFields.layer,
		),
	),
);

// ── Title column: label and visibility ───────────────────────────────────────

const TitlePatch = Schema.Struct({
	titleLabel: Schema.optional(Schema.String),
	titleHidden: Schema.optional(Schema.Boolean),
});

export class UpdateDatabase extends Command.Service<UpdateDatabase>()(
	"notara/UpdateDatabase",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			patch: TitlePatch,
		},
		success: Schema.Void,
		error: Schema.String,
		invalidates: () => [DatabasesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, patch }) =>
				api
					.updateDatabase(workspaceId, databaseId, patch)
					.pipe(Effect.mapError((e) => e.message));
		}),
	);
}

/** Issues UpdateDatabase; `ok` and `failed` are the caller's messages. */
export const updateTitle = <M>(
	args: {
		readonly workspaceId: string;
		readonly databaseId: string;
		readonly patch: typeof TitlePatch.Type;
	},
	ok: M,
	failed: (reason: string) => M,
) =>
	UpdateDatabase.make(args).pipe(
		Command.match({ onSuccess: () => ok, onFailure: failed }),
	);

export const TitleMessage = UiSchema.TaggedEnum({
	ClickedMenu: {},
	ClosedMenu: {},
	ClickedRename: {},
	ChangedName: { value: Schema.String },
	PressedNameKey: { key: Schema.String },
	BlurredName: {},
	ClickedHide: {},
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Ttl = TitleMessage;

export const TitleHeaderNoDeps = Html.component({
	name: "TitleHeader",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Struct({
		mode: Schema.Literals(["closed", "menu", "rename"]),
		name: Schema.String,
	}),
	message: TitleMessage,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	restore: false,
}).make({
	init: () => ({ mode: "closed" as const, name: "" }),
	update: ($, message) => {
		const { workspaceId, database } = $.props;
		const closed = $.evolve({ mode: "closed" });
		const write = (patch: typeof TitlePatch.Type) =>
			updateTitle<typeof Ttl.Type>(
				{ workspaceId, databaseId: database.id, patch },
				Ttl.SucceededWrite(),
				(reason) => Ttl.FailedWrite({ reason }),
			);
		const rename = () => {
			const name = $.model.name.trim();
			return name === "" || name === (database.titleLabel || "Name")
				? closed
				: closed.run(write({ titleLabel: name }));
		};
		return Ttl.match(message, {
			ClickedMenu: () =>
				$.evolve({ mode: $.model.mode === "closed" ? "menu" : "closed" }),
			ClosedMenu: () => ($.model.mode === "rename" ? rename() : closed),
			ClickedRename: () =>
				$.evolve({
					mode: "rename",
					name: database.titleLabel || "Name",
				}).run(focusName),
			ChangedName: ({ value }) => $.evolve({ name: value }),
			PressedNameKey: ({ key }) =>
				key === "Enter" ? rename() : key === "Escape" ? closed : $.model,
			BlurredName: () => ($.model.mode === "rename" ? rename() : $.model),
			ClickedHide: () => closed.run(write({ titleHidden: true })),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't change the column: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, model) => {
		const { database } = h.props;
		const label = database.titleLabel || "Name";
		const anchor = `--col-title-${database.id}`;
		const item = (message: typeof Ttl.Type, text: string) =>
			h.button
				.attr("type", "button")
				.attr("role", "menuitem")
				.class(ui.menuRow)
				.style(INHERIT_FONT)
				.on("click", message)
				.children(text);
		return h.th
			.key("__title__")
			.class(ui.titleTh)
			.attr("data-field-id", "__title__")
			.style({ minWidth: "180px", width: `${fieldWidth("text")}px` })
			.children(
				h.button
					.attr("type", "button")
					.attr("aria-label", `${label} menu`)
					.attr("aria-haspopup", "menu")
					.attr("aria-expanded", model.mode === "closed" ? "false" : "true")
					.class(
						`${ui.thLabel} w-full bg-transparent border-none py-0 pr-0 text-inherit text-left [text-transform:inherit] [letter-spacing:inherit]`,
					)
					.style({ ...INHERIT_FONT, anchorName: anchor })
					.on("click", Ttl.ClickedMenu())
					.children(
						h.span.style({ opacity: "0.7", fontSize: "14px" }).children("🌐"),
						h.span
							.style({
								fontWeight: "500",
								overflow: "hidden",
								textOverflow: "ellipsis",
							})
							.children(label),
					),
				model.mode !== "closed" &&
					h.div
						.popover("auto", true)
						.on("toggle", ({ newState }) =>
							newState === "closed" ? Ttl.ClosedMenu() : undefined,
						)
						.class(popoverClass(false, ""))
						.style({
							...popoverStyle(false, anchor, "200px", "8px"),
							...popoverBox,
						})
						.children(
							model.mode === "rename"
								? h.div.style({ padding: "4px" }).children(
										h.input
											.ref(NameInput)
											.attr("name", "field-rename")
											.attr("aria-label", "Column name")
											.value(model.name)
											.on("input", ({ value }) => Ttl.ChangedName({ value }))
											.on("keydown", ({ key }) => Ttl.PressedNameKey({ key }))
											.on("blur", Ttl.BlurredName())
											.style({
												width: "100%",
												border: "1px solid var(--accent)",
												borderRadius: "4px",
												padding: "4px 8px",
												fontSize: "13px",
												outline: "none",
											}),
									)
								: h.div
										.attr("role", "menu")
										.attr("aria-label", label)
										.children(
											item(Ttl.ClickedRename(), "Rename column"),
											item(Ttl.ClickedHide(), "Hide column"),
										),
						),
			);
	},
});

export const TitleHeader = TitleHeaderNoDeps.pipe(
	Component.provide(UpdateDatabase.layer),
);

export const ShowTitleMessage = UiSchema.TaggedEnum({
	ClickedShow: {},
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Show = ShowTitleMessage;

/** The toolbar's button that brings a hidden title column back. */
export const ShowTitleNoDeps = Html.component({
	name: "ShowTitle",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Null,
	message: ShowTitleMessage,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	restore: false,
}).make({
	init: () => null,
	update: ($, message) =>
		Show.match(message, {
			ClickedShow: () =>
				$.run(
					updateTitle<typeof Show.Type>(
						{
							workspaceId: $.props.workspaceId,
							databaseId: $.props.database.id,
							patch: { titleHidden: false },
						},
						Show.SucceededWrite(),
						(reason) => Show.FailedWrite({ reason }),
					),
				),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't show the column: ${reason}`,
						kind: "error",
					}),
				),
		}),
	view: (h) =>
		h.button
			.attr("type", "button")
			.attr("title", "Show the title column")
			.class(ui.ghost)
			.on("click", Show.ClickedShow())
			.children(`Show ${h.props.database.titleLabel || "Name"} column`),
});

export const ShowTitle = ShowTitleNoDeps.pipe(
	Component.provide(UpdateDatabase.layer),
);

// ── "+": a new property ──────────────────────────────────────────────────────

export const AddPropertyMessage = UiSchema.TaggedEnum({
	ClickedAdd: {},
	Closed: {},
	ChangedName: { value: Schema.String },
	PressedNameKey: { key: Schema.String },
	PickedType: { type: Schema.String },
	ToggledAdvanced: {},
	ChangedOptionDraft: { value: Schema.String },
	PressedOptionKey: { key: Schema.String },
	RemovedOption: { option: Schema.String },
	PickedTarget: { databaseId: Schema.String },
	ChangedFormula: { value: Schema.String },
	ClickedCreate: {},
	SucceededWrite: {},
	FailedWrite: { reason: Schema.String },
});
const Add = AddPropertyMessage;

export class CreateField extends Command.Service<CreateField>()(
	"notara/CreateField",
	{
		args: {
			workspaceId: Schema.String,
			databaseId: Schema.String,
			field: NewField,
		},
		success: AddPropertyMessage,
		invalidates: () => [RecordsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const api = yield* DbApi;
			return ({ workspaceId, databaseId, field }) =>
				api
					.createField(workspaceId, databaseId, field)
					.pipe(
						done<typeof Add.Type>(Add.SucceededWrite(), (reason) =>
							Add.FailedWrite({ reason }),
						),
					);
		}),
	);
}

const PropertyName = Html.ref("NewPropertyName", "input");
const focusPropertyName = HtmlCommand.focus(PropertyName, silent);

const Draft = Schema.Struct({
	name: Schema.String,
	type: Schema.String,
	options: Schema.Array(Schema.String),
	optionDraft: Schema.String,
	relationTargetDbId: Schema.NullOr(Schema.String),
	formula: Schema.String,
	advanced: Schema.Boolean,
});
type Draft = typeof Draft.Type;
const EMPTY: Draft = {
	name: "",
	type: "text",
	options: [],
	optionDraft: "",
	relationTargetDbId: null,
	formula: "",
	advanced: false,
};

/** What Create sends, as AddFieldPopover builds it; null without a name. */
export const newFieldOf = (d: Draft): NewField | null => {
	const name = d.name.trim();
	if (name === "") return null;
	return {
		name,
		type: d.type,
		options: d.type === "select" || d.type === "multiSelect" ? d.options : null,
		relationTargetDbId: d.type === "relation" ? d.relationTargetDbId : null,
		formula: d.type === "formula" ? d.formula.trim() || null : null,
	};
};

const SECTION = {
	fontSize: "11px",
	color: "var(--text-3)",
	marginBottom: "6px",
	fontWeight: "500",
} as const;
const FOLD = {
	marginBottom: "12px",
	borderTop: "1px solid var(--border)",
	paddingTop: "8px",
} as const;

export const AddPropertyNoDeps = Html.component({
	name: "AddProperty",
	props: Schema.Struct({
		workspaceId: Schema.String,
		database: DatabaseSummary,
	}),
	model: Schema.Struct({ open: Schema.Boolean, draft: Draft }),
	message: AddPropertyMessage,
	reads: { toasts: { owner: ToastProvider, optional: true } },
	restore: false,
	queries: {
		databases: {
			query: AllDatabases,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
		pages: {
			query: WorkspacePages,
			args: ({ props }) => ({ workspaceId: props.workspaceId }),
		},
	},
}).make({
	init: () => ({ open: false, draft: EMPTY }),
	update: ($, message) => {
		const draft = (patch: Partial<Draft>) =>
			$.evolve({ draft: (d) => ({ ...d, ...patch }) });
		const create = () => {
			const field = newFieldOf($.model.draft);
			return field === null
				? $.model
				: $.evolve({ open: false, draft: EMPTY }).run(
						CreateField.make({
							workspaceId: $.props.workspaceId,
							databaseId: $.props.database.id,
							field,
						}),
					);
		};
		const addOption = () => {
			const { options, optionDraft } = $.model.draft;
			const option = optionDraft.trim();
			return option === "" || options.includes(option)
				? $.model
				: draft({ options: [...options, option], optionDraft: "" });
		};
		return Add.match(message, {
			ClickedAdd: () =>
				$.model.open
					? $.evolve({ open: false, draft: EMPTY })
					: $.evolve({ open: true }).run(focusPropertyName),
			Closed: () => $.evolve({ open: false, draft: EMPTY }),
			ChangedName: ({ value }) => draft({ name: value }),
			PressedNameKey: ({ key }) => (key === "Enter" ? create() : $.model),
			PickedType: ({ type }) => draft({ type }),
			ToggledAdvanced: () => draft({ advanced: !$.model.draft.advanced }),
			ChangedOptionDraft: ({ value }) => draft({ optionDraft: value }),
			PressedOptionKey: ({ key }) => (key === "Enter" ? addOption() : $.model),
			RemovedOption: ({ option }) =>
				draft({ options: $.model.draft.options.filter((o) => o !== option) }),
			PickedTarget: ({ databaseId }) =>
				draft({ relationTargetDbId: databaseId === "" ? null : databaseId }),
			ChangedFormula: ({ value }) => draft({ formula: value }),
			ClickedCreate: () => create(),
			SucceededWrite: () => $.model,
			FailedWrite: ({ reason }) =>
				$.send(
					ToastProvider,
					ToastMessage.Pushed({
						title: `Couldn't add the property: ${reason}`,
						kind: "error",
					}),
				),
		});
	},
	view: (h, { open, draft }) => {
		const anchor = `--add-${h.props.database.id}`;
		const typeRow = (ft: (typeof FIELD_TYPE_SPECS)[number]) =>
			h.button
				.key(ft.type)
				.attr("type", "button")
				.attr("role", "radio")
				.attr("aria-checked", draft.type === ft.type ? "true" : "false")
				.class("w-full text-left border-none")
				.style({
					display: "flex",
					alignItems: "center",
					gap: "8px",
					padding: "5px 8px",
					borderRadius: "4px",
					cursor: "pointer",
					background:
						draft.type === ft.type ? "var(--hover-ink)" : "transparent",
					fontSize: "13px",
				})
				.on("click", Add.PickedType({ type: ft.type }))
				.children(
					h.span
						.style({
							width: "20px",
							textAlign: "center",
							fontSize: "11px",
							opacity: "0.6",
						})
						.children(ft.icon),
					h.span.children(ft.label),
					draft.type === ft.type &&
						h.span
							.style({
								marginLeft: "auto",
								color: "var(--accent)",
								fontSize: "12px",
							})
							.children("✓"),
				);
		const pages = AsyncResult.isSuccess(h.queries.pages)
			? h.queries.pages.value
			: [];
		const databases = AsyncResult.isSuccess(h.queries.databases)
			? h.queries.databases.value
			: [];
		const field = (style: Record<string, string>) => ({
			width: "100%",
			border: "1px solid var(--border)",
			borderRadius: "4px",
			padding: "6px 8px",
			fontSize: "13px",
			outline: "none",
			boxSizing: "border-box",
			...style,
		});

		return h.th
			.style({
				width: "40px",
				position: "sticky",
				right: "0",
				background: "var(--bg)",
				borderLeft: "1px solid var(--border)",
				zIndex: "2",
			})
			.children(
				h.button
					.attr("type", "button")
					.class(ui.addProperty)
					.style({ anchorName: anchor })
					.attr("title", "Add property")
					.attr("aria-label", "Add property")
					.attr("aria-expanded", open ? "true" : "false")
					.on("click", Add.ClickedAdd())
					.children("+"),
				open &&
					h.div
						.popover("auto", true)
						.on("toggle", ({ newState }) =>
							newState === "closed" ? Add.Closed() : undefined,
						)
						.attr("role", "dialog")
						.attr("aria-label", "New property")
						.class(
							popoverClass(
								false,
								"text-left normal-case tracking-normal font-normal [font-family:var(--font-ui)]",
							),
						)
						.style({
							...popoverStyle(false, anchor, "300px", "8px"),
							...popoverBox,
						})
						.children(
							h.div
								.attr("data-add-field", "")
								.style({
									padding: "4px",
									display: "flex",
									flexDirection: "column",
									maxHeight: "calc(70vh - 16px)",
								})
								.children(
									h.div
										.style({ flex: "1", overflowY: "auto", minHeight: "0" })
										.children(
											h.div
												.style({
													fontSize: "13px",
													fontWeight: "600",
													marginBottom: "12px",
												})
												.children("New property"),
											h.input
												.ref(PropertyName)
												.attr("name", "new-property-name")
												.attr("placeholder", "Property name")
												.attr("aria-label", "Property name")
												.value(draft.name)
												.on("input", ({ value }) => Add.ChangedName({ value }))
												.on("keydown", ({ key }) => Add.PressedNameKey({ key }))
												.style(field({ marginBottom: "12px" })),
											h.div.style(SECTION).children("TYPE"),
											h.div
												.attr("role", "radiogroup")
												.attr("aria-label", "Type")
												.style({
													display: "flex",
													flexDirection: "column",
													gap: "2px",
													marginBottom: "12px",
												})
												.children(
													FIELD_TYPE_SPECS.filter((s) => s.basic).map(typeRow),
													h.button
														.attr("type", "button")
														.attr(
															"aria-expanded",
															draft.advanced ? "true" : "false",
														)
														.class(
															"w-full text-left bg-transparent border-none",
														)
														.on("click", Add.ToggledAdvanced())
														.style({
															display: "flex",
															alignItems: "center",
															gap: "8px",
															padding: "5px 8px",
															cursor: "pointer",
															fontSize: "12px",
															color: "var(--text-3)",
															marginTop: "4px",
														})
														.children(
															h.span
																.style({
																	fontSize: "10px",
																	transition: "transform 0.15s",
																	transform: draft.advanced
																		? "rotate(90deg)"
																		: "rotate(0deg)",
																})
																.children("▶"),
															h.span.children(
																draft.advanced
																	? "Hide advanced"
																	: "Show advanced",
															),
														),
													draft.advanced &&
														FIELD_TYPE_SPECS.filter((s) => !s.basic).map(
															typeRow,
														),
												),
											(draft.type === "select" ||
												draft.type === "multiSelect") &&
												h.div.style(FOLD).children(
													h.div.style(SECTION).children("OPTIONS"),
													h.div
														.style({
															display: "flex",
															flexDirection: "column",
															gap: "3px",
														})
														.children(
															draft.options.map((opt) =>
																h.div
																	.key(opt)
																	.style({
																		display: "flex",
																		alignItems: "center",
																		gap: "6px",
																		padding: "2px 4px",
																	})
																	.children(
																		h.span.style({
																			display: "inline-block",
																			background: optionDot(draft.options, opt),
																			borderRadius: "50%",
																			width: "8px",
																			height: "8px",
																			flexShrink: "0",
																		}),
																		h.span
																			.style({ fontSize: "13px", flex: "1" })
																			.children(opt),
																		h.button
																			.attr("type", "button")
																			.attr("aria-label", `Remove ${opt}`)
																			.on(
																				"click",
																				Add.RemovedOption({ option: opt }),
																			)
																			.style({
																				background: "none",
																				border: "none",
																				cursor: "pointer",
																				color: "var(--border-mid)",
																				fontSize: "14px",
																				padding: "2px",
																				lineHeight: "1",
																			})
																			.children("×"),
																	),
															),
															h.div
																.style({
																	display: "flex",
																	alignItems: "center",
																	gap: "6px",
																	padding: "2px 4px",
																})
																.children(
																	h.span
																		.style({ opacity: "0.5", fontSize: "12px" })
																		.children("+"),
																	h.input
																		.attr("name", "new-option")
																		.attr("placeholder", "Add option")
																		.attr("aria-label", "Add option")
																		.value(draft.optionDraft)
																		.on("input", ({ value }) =>
																			Add.ChangedOptionDraft({ value }),
																		)
																		.on(
																			"keydown",
																			({ key }) =>
																				key === "Enter"
																					? Add.PressedOptionKey({ key })
																					: undefined,
																			{ preventDefault: true },
																		)
																		.style({
																			flex: "1",
																			border: "none",
																			outline: "none",
																			fontSize: "13px",
																			padding: "2px 0",
																		}),
																),
														),
												),
											draft.type === "formula" &&
												h.div.style(FOLD).children(
													h.div.style(SECTION).children("EXPRESSION"),
													h.textarea
														.attr("name", "formula")
														.attr("aria-label", "Expression")
														.attr(
															"placeholder",
															'e.g. prop("Price") * prop("Qty")',
														)
														.attr("rows", "3")
														.value(draft.formula)
														.on("input", ({ value }) =>
															Add.ChangedFormula({ value }),
														)
														.style(
															field({
																fontSize: "12px",
																fontFamily:
																	"ui-monospace, SFMono-Regular, Menlo, monospace",
																resize: "vertical",
															}),
														),
													h.div
														.style({
															fontSize: "10px",
															color: "var(--text-3)",
															marginTop: "4px",
														})
														.children(
															"Refs: ",
															h.code.children('prop("Field Name")'),
															" · Ops: ",
															h.code.children("+ - * /"),
															" · Fns: ",
															h.code.children("if, sum, round, min, max"),
														),
												),
											draft.type === "relation" &&
												h.div.style(FOLD).children(
													h.div.style(SECTION).children("RELATE TO"),
													h.select
														.attr("name", "relation-target")
														.attr("aria-label", "Relate to")
														.value(draft.relationTargetDbId ?? "")
														.on("change", ({ value }) =>
															Add.PickedTarget({ databaseId: value }),
														)
														.style(field({}))
														.children(
															h.option
																.key("")
																.attr("value", "")
																.children("Select a database…"),
															databases.map((db) =>
																h.option
																	.key(db.id)
																	.attr("value", db.id)
																	.children(
																		`${db.name} — ${pages.find((p) => p.id === db.pageId)?.title || "Untitled page"}`,
																	),
															),
														),
												),
										),
									h.div
										.style({
											flexShrink: "0",
											paddingTop: "8px",
											borderTop: "1px solid var(--border)",
											marginTop: "8px",
										})
										.children(
											h.button
												.attr("type", "button")
												.class(`${buttonClass.primary} w-full`)
												.attr(
													"disabled",
													draft.name.trim() === "" ? "" : undefined,
												)
												.on("click", Add.ClickedCreate())
												.children("Create"),
										),
								),
						),
			);
	},
});

export const AddProperty = AddPropertyNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(CreateField.layer, AllDatabases.layer, WorkspacePages.layer),
	),
);
