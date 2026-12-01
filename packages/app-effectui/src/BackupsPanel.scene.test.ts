import { Component } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { DEFAULT_S3_SETTINGS } from "./adminDomain.ts";
import {
	BackupsMessage,
	BackupsPanelNoDeps,
	ReloadWhenServerIsBack,
	RestoreBackup,
	SaveBackupSettings,
} from "./BackupsPanel.ts";

const enabled = { ...DEFAULT_S3_SETTINGS, s3Enabled: true, s3Bucket: "b" };
const restoreButton = HtmlLocator.role("button", { name: "Restore" });

describe("BackupsPanel", () => {
	it.effect(
		"S3 fields stay hidden until backup is enabled; save sends the form",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(BackupsPanelNoDeps, {});
				scene
					.loaded("settings", DEFAULT_S3_SETTINGS)
					.expect(HtmlLocator.label("Bucket"))
					.toBeAbsent()
					.change(HtmlLocator.label("Enable S3 backup"), { checked: true })
					.loaded("backups", [])
					.type(HtmlLocator.label("Bucket"), "my-bucket")
					.click(HtmlLocator.role("button", { name: "Save" }))
					.expectExact(
						SaveBackupSettings.make({
							settings: {
								...DEFAULT_S3_SETTINGS,
								s3Enabled: true,
								s3Bucket: "my-bucket",
							},
						}),
					)
					.resolve(SaveBackupSettings, BackupsMessage.SucceededSave())
					.expect(HtmlLocator.role("button", { name: "Saved ✓" }))
					.toExist();
			}),
	);

	it.effect(
		"restore needs a backup AND the typed word, then waits for the server",
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(BackupsPanelNoDeps, {});
				scene
					.loaded("settings", enabled)
					.loaded("backups", [
						{
							key: "backups/b1.zip",
							size: 2048,
							lastModified: "2026-01-01T00:00:00Z",
						},
					])
					.expect(restoreButton)
					.toBeDisabled()
					.change(HtmlLocator.role("combobox", { name: "Backup to restore" }), {
						value: "backups/b1.zip",
					})
					.expect(restoreButton)
					.toBeDisabled()
					.type(
						HtmlLocator.label("Type RESTORE to confirm overwriting all data"),
						"restore",
					)
					.expect(restoreButton)
					.toBeDisabled()
					.type(
						HtmlLocator.label("Type RESTORE to confirm overwriting all data"),
						"RESTORE",
					)
					.click(restoreButton)
					.expectExact(RestoreBackup.make({ key: "backups/b1.zip" }))
					.resolve(
						RestoreBackup,
						BackupsMessage.SucceededRestore({ snapshot: "backups/snap.zip" }),
					)
					.expectExact(ReloadWhenServerIsBack.make())
					.resolve(ReloadWhenServerIsBack, Component.noop)
					.expect(
						Locator.text(
							"Restored (safety snapshot: backups/snap.zip). The server is restarting, reloading shortly…",
						),
					)
					.toExist();
			}),
	);

	it.effect("a failed restore says why and stays retryable", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(BackupsPanelNoDeps, {});
			scene
				.loaded("settings", enabled)
				.loaded("backups", [
					{ key: "k", size: 1, lastModified: "2026-01-01T00:00:00Z" },
				])
				.change(HtmlLocator.role("combobox", { name: "Backup to restore" }), {
					value: "k",
				})
				.type(
					HtmlLocator.label("Type RESTORE to confirm overwriting all data"),
					"RESTORE",
				)
				.click(restoreButton)
				.resolve(
					RestoreBackup,
					BackupsMessage.FailedRestore({ error: "S3 unreachable" }),
				)
				.expect(Locator.text("S3 unreachable"))
				.toExist()
				.expect(restoreButton)
				.toBeDisabled(false);
		}),
	);
});
