import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { DbApi } from "./DbApi.ts";
import { NewField, RecordsTag } from "./dbDomain.ts";
import { done } from "./dbFieldShared.ts";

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
export const Add = AddPropertyMessage;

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

export const Draft = Schema.Struct({
	name: Schema.String,
	type: Schema.String,
	options: Schema.Array(Schema.String),
	optionDraft: Schema.String,
	relationTargetDbId: Schema.NullOr(Schema.String),
	formula: Schema.String,
	advanced: Schema.Boolean,
});
export type Draft = typeof Draft.Type;
export const EMPTY: Draft = {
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

export const SECTION = {
	fontSize: "11px",
	color: "var(--text-3)",
	marginBottom: "6px",
	fontWeight: "500",
} as const;
export const FOLD = {
	marginBottom: "12px",
	borderTop: "1px solid var(--border)",
	paddingTop: "8px",
} as const;
