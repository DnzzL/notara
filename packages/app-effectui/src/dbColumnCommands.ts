import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { DbApi } from "./DbApi.ts";
import { FieldPatch, NewField, RecordsTag } from "./dbDomain.ts";
import { done } from "./dbFieldShared.ts";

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

export const colDone = done<typeof Col.Type>(Col.SucceededWrite(), (reason) =>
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
