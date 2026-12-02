import { FIELD_TYPE_SPECS, fieldTypeSpec } from "@notara/shared";
import { Layer, Schema } from "effect";
import { Component, type View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
} from "./DatabaseProvider.ts";
import {
	ColumnMessage,
	DeleteField,
	DuplicateField,
	ReorderFields,
	UpdateField,
} from "./dbColumnCommands.ts";
import {
	COLUMN,
	focusFormula,
	focusOption,
	formulaEditor,
	optionsEditor,
} from "./dbColumnEditors.ts";
import { cycleSort, moveBefore, moveColumn } from "./dbColumnMoves.ts";
import { DatabaseSummary, Field, fieldGlyph, fieldWidth } from "./dbDomain.ts";
import { popoverClass, popoverStyle } from "./dbEditors.ts";
import { focusName, NameInput } from "./dbFieldShared.ts";
import { INHERIT_FONT, popoverBox, ui } from "./dbUi.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const Col = ColumnMessage;

const Mode = Schema.Literals([
	"closed",
	"menu",
	"type",
	"rename",
	"options",
	"formula",
]);

export const ColumnHeaderNoDeps = Html.component({
	name: "ColumnHeader",
	props: Schema.Struct({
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
		ws: WorkspaceContext,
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
		const { database, field } = $.props;
		const workspaceId = $.reads.ws.workspace.id;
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
			kit
				.menuItem(h, { look: "columnRow" })
				.attr("role", "menuitem")
				.style(INHERIT_FONT)
				.on("click", message)
				.children(...label);
		const divider = h.div
			.attr("role", "separator")
			.style({ borderTop: "1px solid var(--border)", margin: "4px 0" });
		const dim = (glyph: string) =>
			h.span.style({ opacity: "0.5" }).children(glyph);

		const body =
			model.mode === "options"
				? optionsEditor(h, field, model)
				: model.mode === "formula"
					? formulaEditor(h, field, model)
					: model.mode === "rename"
						? h.div.style({ padding: "4px" }).children(
								kit
									.input(h)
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
											kit
												.menuItem(h, {
													look: "fieldTypeRow",
													on: ft.type === field.type,
												})
												.key(ft.type)
												.attr("role", "menuitemradio")
												.attr(
													"aria-checked",
													ft.type === field.type ? "true" : "false",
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
										item(Col.ClickedDelete(), "Delete"),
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
						kit
							.button(h, { look: "sortToggle" })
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
						kit
							.button(h, { look: "columnMenuTrigger" })
							.attr("aria-label", `${field.name} menu`)
							.attr("aria-haspopup", "menu")
							.attr("aria-expanded", model.mode === "closed" ? "false" : "true")
							.on("click", Col.ClickedMenu())
							.children("▼"),
					),
				model.mode !== "closed" &&
					h.div
						.popover("auto", true)
						.attr("data-fit", "")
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
