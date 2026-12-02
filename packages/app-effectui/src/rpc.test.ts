import { describe, expect, it } from "vitest";
import { WorkspaceDetails } from "./adminDomain.ts";
import { DatabaseSummary, Field, SavedView } from "./dbDomain.ts";
import { BlockSummary, PageSummary, Workspace } from "./domain.ts";
import { Member } from "./ShareApi.ts";
import { SearchHit } from "./ShellApi.ts";

// The UI's models are picked from the schemas of @notara/shared. `Struct.pick`
// of a key shared no longer has silently drops it (tsc then fails where the
// field is read; this fails where it is not). Renaming a field in
// packages/shared turns it red.
const models: ReadonlyArray<
	readonly [string, { readonly fields: Record<string, unknown> }, string[]]
> = [
	[
		"Workspace",
		Workspace,
		["id", "name", "slug", "role", "inviteToken", "isDemo"],
	],
	[
		"WorkspaceDetails",
		WorkspaceDetails,
		["id", "name", "slug", "role", "inviteToken"],
	],
	[
		"PageSummary",
		PageSummary,
		[
			"id",
			"title",
			"icon",
			"parentId",
			"sortOrder",
			"isDeleted",
			"isFavorite",
			"updatedBy",
			"updatedByKeyName",
		],
	],
	[
		"BlockSummary",
		BlockSummary,
		["id", "type", "content", "parentId", "index"],
	],
	["SearchHit", SearchHit, ["type", "id", "title", "content", "pageId"]],
	[
		"DatabaseSummary",
		DatabaseSummary,
		[
			"id",
			"pageId",
			"name",
			"titleLabel",
			"titleHidden",
			"sortOrder",
			"isDeleted",
		],
	],
	[
		"SavedView",
		SavedView,
		["id", "name", "type", "groupByFieldId", "config", "isDefault"],
	],
	[
		"Field",
		Field,
		[
			"id",
			"name",
			"type",
			"options",
			"relationTargetDbId",
			"formula",
			"sortOrder",
		],
	],
	["Member (share)", Member, ["userId", "name", "email"]],
];

describe("UI models keep every field picked from shared", () => {
	for (const [name, model, expected] of models)
		it(name, () => {
			expect(Object.keys(model.fields).toSorted()).toEqual(expected.toSorted());
		});
});
