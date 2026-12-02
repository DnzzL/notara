import { Component } from "@effect/ui";
import { HtmlLocator } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
	ImportEvents,
	ImportMessage,
	ImportModalNoDeps,
	ImportNotion,
	ReloadPage,
} from "./ImportModal.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import { workspaceScene } from "./testWorkspace.ts";

const zip = new File(["x"], "export.zip", { type: "application/zip" });
const props = { workspaceId: "w1" };
const picker = HtmlLocator.label("Notion export (.zip)");
const importButton = HtmlLocator.role("button", { name: "Import" });

describe("ImportModal", () => {
	it.effect(
		"Import is disabled until a .zip is chosen; other files are ignored",
		() =>
			Effect.gen(function* () {
				const scene = yield* workspaceScene(ImportModalNoDeps, props);
				scene
					.expect(importButton)
					.toBeDisabled()
					.change(picker, { files: [new File(["x"], "notes.txt")] })
					.expect(importButton)
					.toBeDisabled()
					.change(picker, { files: [zip] })
					.expect(Locator.text("export.zip"))
					.toExist()
					.expect(Locator.text("0.0 MB"))
					.toExist()
					.expect(importButton)
					.toBeDisabled(false);
			}),
	);

	it.effect("uploads, locks the dialog, shows the summary, then reloads", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(ImportModalNoDeps, props);
			scene
				.change(picker, { files: [zip] })
				.click(importButton)
				.expectExact(ImportNotion.make({ workspaceId: "w1", file: zip }))
				.expect(HtmlLocator.role("button", { name: "Close" }))
				.toBeDisabled()
				.resolve(
					ImportNotion,
					ImportMessage.SucceededImport({
						summary: {
							pagesCreated: 3,
							pagesUpdated: 1,
							databasesCreated: 0,
							databasesUpdated: 0,
						},
					}),
				)
				.expect(
					Locator.text(
						"3 page(s) and 0 database(s) created, 1 page(s) and 0 database(s) updated.",
					),
				)
				.toExist()
				.expectExact(ReloadPage.make())
				.resolve(ReloadPage, Component.noop);
		}),
	);

	it.effect(
		"a failed import goes back to the file and says why in a toast; close emits",
		() =>
			Effect.gen(function* () {
				const scene = yield* workspaceScene(ImportModalNoDeps, props);
				scene
					.shared(ToastProvider, { toasts: [] })
					.change(picker, { files: [zip] })
					.click(importButton)
					.resolve(
						ImportNotion,
						ImportMessage.FailedImport({ error: "413 too large" }),
					)
					.sent(
						ToastProvider,
						ToastMessage.Pushed({
							title: "Import failed",
							description: "413 too large",
							kind: "error",
						}),
					)
					.expect(importButton)
					.toExist()
					.click(HtmlLocator.role("button", { name: "Cancel" }))
					.emitted(ImportEvents.Closed());
			}),
	);
});
