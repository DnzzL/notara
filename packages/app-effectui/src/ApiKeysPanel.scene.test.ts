import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	ApiKeysMessage,
	ApiKeysPanelNoDeps,
	CopyApiKey,
	CreateApiKey,
	RevokeApiKey,
} from "./ApiKeysPanel.ts";

const key = {
	id: "k1",
	name: "CI",
	keyPrefix: "nt_ab12",
	scope: "read" as const,
	rootPageId: null,
	createdAt: "2026-01-02T00:00:00Z",
	lastUsedAt: null,
};
const form = HtmlLocator.role("form", { name: "New API key" });

describe("ApiKeysPanel", () => {
	it.effect("empty list invites to create a first key", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ApiKeysPanelNoDeps, {
				workspaceId: "w1",
			});
			scene
				.loaded("pages", [])
				.loaded("keys", [])
				.expect(Locator.text("No keys yet"))
				.toExist();
		}),
	);

	it.effect(
		"a blank name never reaches the server; default scope is read",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(ApiKeysPanelNoDeps, {
					workspaceId: "w1",
				});
				scene
					.loaded("pages", [])
					.loaded("keys", [])
					.type(HtmlLocator.label("Key name"), "   ")
					.submit(form)
					.expectNone()
					.type(HtmlLocator.label("Key name"), " CI pipeline ")
					.submit(form)
					.expectExact(
						CreateApiKey.make({
							workspaceId: "w1",
							name: "CI pipeline",
							scope: "read",
							rootPageId: "",
						}),
					)
					.resolve(
						CreateApiKey,
						ApiKeysMessage.SucceededCreate({
							key: {
								id: "k2",
								name: "CI pipeline",
								keyPrefix: "nt_zz99",
								scope: "read",
								rootPageId: null,
								rawKey: "nt_zz99_SECRET",
								createdAt: "2026-01-03T00:00:00Z",
							},
						}),
					)
					.expect(Locator.text("nt_zz99_SECRET"))
					.toExist()
					.click(HtmlLocator.role("button", { name: "Dismiss" }))
					.expect(Locator.text("nt_zz99_SECRET"))
					.toBeAbsent();
			}),
	);

	it.effect("the raw key can be copied from the one-time banner", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ApiKeysPanelNoDeps, {
				workspaceId: "w1",
			});
			scene
				.loaded("pages", [])
				.loaded("keys", [])
				.type(HtmlLocator.label("Key name"), "x")
				.submit(form)
				.resolve(
					CreateApiKey,
					ApiKeysMessage.SucceededCreate({
						key: {
							id: "k2",
							name: "x",
							keyPrefix: "p",
							scope: "read",
							rootPageId: null,
							rawKey: "RAW",
							createdAt: "2026-01-03T00:00:00Z",
						},
					}),
				)
				.click(HtmlLocator.role("button", { name: "Copy" }))
				.expectExact(CopyApiKey.make({ text: "RAW" }))
				.resolve(CopyApiKey, ApiKeysMessage.Failed({ error: "no clipboard" }))
				.expect(Locator.text("no clipboard"))
				.toExist();
		}),
	);

	it.effect("revoking asks first, then revokes", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(ApiKeysPanelNoDeps, {
				workspaceId: "w1",
			});
			scene
				.loaded("pages", [])
				.loaded("keys", [key])
				.click(HtmlLocator.role("button", { name: "Revoke CI" }))
				.expectNone()
				.click(HtmlLocator.role("button", { name: "Keep" }))
				.click(HtmlLocator.role("button", { name: "Revoke CI" }))
				.click(HtmlLocator.role("button", { name: "Confirm revoke" }))
				.expectExact(RevokeApiKey.make({ workspaceId: "w1", id: "k1" }))
				.resolve(RevokeApiKey, ApiKeysMessage.SucceededRevoke());
		}),
	);
});
