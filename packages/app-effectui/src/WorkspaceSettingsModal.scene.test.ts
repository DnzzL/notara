import { HtmlLocator } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { workspaceScene } from "./testWorkspace.ts";
import {
	ApiActivityNoDeps,
	WorkspaceSettingsEvents,
	WorkspaceSettingsModal,
} from "./WorkspaceSettingsModal.ts";

const entry = (id: string, keyId: string, keyName: string) => ({
	id,
	at: "2026-01-02T03:04:05Z",
	keyId,
	keyName,
	operation: "createPage",
	target: "Notes",
});

describe("ApiActivity", () => {
	it.effect(
		"lists API writes, and keeps every key in the picker once filtered",
		() =>
			Effect.gen(function* () {
				const scene = yield* workspaceScene(ApiActivityNoDeps, {
					workspaceId: "w1",
				});
				scene
					.loaded("audit", [entry("a1", "k1", "CI"), entry("a2", "k2", "Bot")])
					.expect(HtmlLocator.role("option", { name: "Bot" }))
					.toExist()
					.change(HtmlLocator.role("combobox", { name: "Filter by key" }), "k1")
					.loaded("audit", [entry("a1", "k1", "CI")])
					.expect(HtmlLocator.role("option", { name: "Bot" }))
					.toExist();
			}),
	);

	it.effect("says so when no key has written anything", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(ApiActivityNoDeps, {
				workspaceId: "w1",
			});
			scene
				.loaded("audit", [])
				.expect(Locator.text("No API writes yet."))
				.toExist();
		}),
	);
});

describe("WorkspaceSettingsModal", () => {
	it.effect("is titled with the workspace and emits Closed", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(WorkspaceSettingsModal, {
				workspace: {
					id: "w1",
					name: "Acme",
					slug: "acme",
					role: "member",
					inviteToken: null,
				},
				origin: "https://notara.test",
			});
			scene
				.expect(
					HtmlLocator.role("dialog", { name: "Workspace settings — Acme" }),
				)
				.toExist()
				.click(HtmlLocator.role("button", { name: "Close" }))
				.emitted(WorkspaceSettingsEvents.Closed());
		}),
	);
});
