import { FIELD_TYPE_SPECS } from "@notara/shared";
import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import {
	Add,
	AddPropertyMessage,
	CreateField,
	Draft,
	EMPTY,
	FOLD,
	newFieldOf,
	SECTION,
} from "./dbAddPropertyDraft.ts";
import { optionDot } from "./dbCells.ts";
import { DatabaseSummary } from "./dbDomain.ts";
import { popoverClass, popoverStyle } from "./dbEditors.ts";
import { silent } from "./dbFieldShared.ts";
import { AllDatabases } from "./dbQueries.ts";
import { popoverBox } from "./dbUi.ts";
import { WorkspacePages } from "./queries.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";

const PropertyName = Html.ref("NewPropertyName", "input");
const focusPropertyName = HtmlCommand.focus(PropertyName, silent);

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
			kit
				.button(h, { look: "rowButton" })
				.key(ft.type)
				.attr("role", "radio")
				.attr("aria-checked", draft.type === ft.type ? "true" : "false")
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
				kit
					.button(h, { look: "addProperty" })
					.style({ anchorName: anchor })
					.attr("title", "Add property")
					.attr("aria-label", "Add property")
					.attr("aria-expanded", open ? "true" : "false")
					.on("click", Add.ClickedAdd())
					.children("+"),
				open &&
					h.div
						.popover("auto", true)
						.attr("data-fit", "")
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
											kit
												.input(h)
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
													kit
														.button(h, { look: "rowButtonBare" })
														.attr(
															"aria-expanded",
															draft.advanced ? "true" : "false",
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
																		kit
																			.button(h, { look: "plain" })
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
																	kit
																		.input(h)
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
													kit
														.textarea(h)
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
													kit
														.select(h)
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
											kit
												.button(h, {
													variant: "primary",
													size: "sm",
													full: true,
												})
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
