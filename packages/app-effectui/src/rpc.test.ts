import { AppRpc } from "@notara/shared";
import { describe, expect, it } from "vitest";
import { ApiKey, AuditEntry, Member, WorkspaceDetails } from "./adminDomain.ts";
import { DatabaseSummary, SavedView } from "./dbDomain.ts";
import { BlockSummary, PageSummary, Workspace } from "./domain.ts";
import { Backlink, SearchHit, Template } from "./ShellApi.ts";

// The UI keeps its own schemas for its models (an Effect UI model is a
// Schema). Each must read only fields the shared RPC response still has: tsc
// catches it where a response flows into a service, this catches it where a
// schema is only a model. Renaming a field in packages/shared turns it red.
const responseFields = (tag: string): ReadonlyArray<string> => {
	// biome-ignore lint/suspicious/noExplicitAny: reading the schema's own shape
	const success = (AppRpc.requests.get(tag) as any).successSchema;
	const struct = success.fields ?? success.value.fields;
	return Object.keys(struct);
};

const reads: ReadonlyArray<
	readonly [string, { readonly fields: Record<string, unknown> }]
> = [
	["getMyWorkspaces", Workspace],
	["listPages", PageSummary],
	["listBlocks", BlockSummary],
	["globalSearch", SearchHit],
	["listTemplates", Template],
	["getBacklinks", Backlink],
	["getMyWorkspaces", WorkspaceDetails],
	["getWorkspaceMembers", Member],
	["listApiKeys", ApiKey],
	["listAuditLog", AuditEntry],
	["listDatabases", DatabaseSummary],
	["createView", SavedView],
];

describe("UI models read fields the shared RPC responses have", () => {
	for (const [tag, model] of reads)
		it(`${tag}`, () => {
			const have = responseFields(tag);
			for (const field of Object.keys(model.fields))
				expect(have, `${tag} no longer has "${field}"`).toContain(field);
		});
});
