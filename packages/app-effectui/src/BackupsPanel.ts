import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { buttonClass } from "#button-styles";
import { AdminApi } from "./AdminApi.ts";
import {
	BACKUP_SCHEDULE_LABELS,
	BackupResult,
	BackupSchedule,
	BackupSettingsTag,
	BackupsTag,
	DEFAULT_S3_SETTINGS,
	S3Settings,
} from "./adminDomain.ts";
import { BackupList, BackupSettings } from "./adminQueries.ts";

export const RESTORE_WORD = "RESTORE";

const TextField = Schema.Literals([
	"s3Endpoint",
	"s3Region",
	"s3Bucket",
	"s3AccessKeyId",
	"s3SecretAccessKey",
	"s3Prefix",
]);

export const BackupsMessage = UiSchema.TaggedEnum({
	LoadedSettings: { settings: S3Settings },
	ToggledEnabled: { enabled: Schema.Boolean },
	ChangedText: { name: TextField, value: Schema.String },
	ChangedSchedule: { value: Schema.String },
	ChangedKeepLast: { value: Schema.String },
	ClickedSave: {},
	SucceededSave: {},
	FailedSave: { error: Schema.String },
	ClickedBackup: {},
	SucceededBackup: { result: BackupResult },
	FailedBackup: { error: Schema.String },
	SelectedBackup: { key: Schema.String },
	ChangedConfirmText: { value: Schema.String },
	ClickedRestore: {},
	SucceededRestore: { snapshot: Schema.String },
	FailedRestore: { error: Schema.String },
});

export class SaveBackupSettings extends Command.Service<SaveBackupSettings>()(
	"notara/SaveBackupSettings",
	{
		args: { settings: S3Settings },
		success: BackupsMessage,
		invalidates: () => [BackupSettingsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ settings }) =>
				admin.saveBackupSettings(settings).pipe(
					Effect.match({
						onSuccess: () => BackupsMessage.SucceededSave(),
						onFailure: (e) => BackupsMessage.FailedSave({ error: e.message }),
					}),
				);
		}),
	);
}

export class TriggerBackup extends Command.Service<TriggerBackup>()(
	"notara/TriggerBackup",
	{ success: BackupsMessage, invalidates: () => [BackupsTag] },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return () =>
				admin.triggerBackup.pipe(
					Effect.match({
						onSuccess: (result) => BackupsMessage.SucceededBackup({ result }),
						onFailure: (e) => BackupsMessage.FailedBackup({ error: e.message }),
					}),
				);
		}),
	);
}

export class RestoreBackup extends Command.Service<RestoreBackup>()(
	"notara/RestoreBackup",
	{ args: { key: Schema.String }, success: BackupsMessage },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ key }) =>
				admin.restoreBackup(key).pipe(
					Effect.match({
						onSuccess: (snapshot) =>
							BackupsMessage.SucceededRestore({ snapshot }),
						onFailure: (e) =>
							BackupsMessage.FailedRestore({ error: e.message }),
					}),
				);
		}),
	);
}

// The server exits and the orchestrator relaunches it: poll /health for up to
// 60s, then reload. Silent: the page is replaced, or the user is left with the
// "restarting" message.
export class ReloadWhenServerIsBack extends Command.Service<ReloadWhenServerIsBack>()(
	"notara/ReloadWhenServerIsBack",
	{},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			const poll = Effect.gen(function* () {
				for (let i = 0; i < 30; i++) {
					yield* Effect.sleep("2 seconds");
					if (yield* admin.serverIsUp) {
						window.location.reload();
						return;
					}
				}
			});
			return () => poll;
		}),
	);
}

// The app's `name` attributes (components/BackupsPanel.tsx).
const FIELD_NAMES: Record<typeof TextField.Type, string> = {
	s3Endpoint: "s3-endpoint",
	s3Region: "s3-region",
	s3Bucket: "s3-bucket",
	s3AccessKeyId: "s3-access-key-id",
	s3SecretAccessKey: "s3-secret-access-key",
	s3Prefix: "s3-prefix",
};

// What the app keeps in localStorage after a backup.
const LAST_BACKUP_KEY = "notara:lastBackup";

const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;

const decodeSchedule = Schema.decodeUnknownSync(BackupSchedule);

export const BackupsPanelNoDeps = Html.component({
	name: "BackupsPanel",
	model: Schema.Struct({
		settings: S3Settings,
		// Once the user edits, a late server answer must not overwrite the form.
		dirty: Schema.Boolean,
		save: Schema.Literals(["idle", "saving", "saved"]),
		backup: Schema.Literals(["idle", "running", "success"]),
		backupMessage: Schema.String,
		lastBackup: Schema.NullOr(Schema.String),
		selectedKey: Schema.String,
		confirmText: Schema.String,
		restore: Schema.Literals(["idle", "running", "done"]),
		restoreMessage: Schema.String,
		error: Schema.NullOr(Schema.String),
	}),
	message: BackupsMessage,
	queries: {
		settings: {
			query: BackupSettings,
			args: () => ({}),
			onChange: (result) =>
				AsyncResult.isSuccess(result)
					? BackupsMessage.LoadedSettings({ settings: result.value })
					: BackupsMessage.FailedSave({
							error: "Could not load backup settings",
						}),
		},
		backups: {
			query: BackupList,
			args: ({ model }) => (model.settings.s3Enabled ? {} : undefined),
		},
	},
	restore: false,
}).make({
	init: () => ({
		settings: DEFAULT_S3_SETTINGS,
		dirty: false,
		save: "idle",
		backup: "idle",
		backupMessage: "",
		lastBackup:
			typeof localStorage === "undefined"
				? null
				: localStorage.getItem(LAST_BACKUP_KEY),
		selectedKey: "",
		confirmText: "",
		restore: "idle",
		restoreMessage: "",
		error: null,
	}),
	update: {
		LoadedSettings: ($, { settings }) =>
			$.model.dirty ? $.model : $.evolve({ settings }),
		ToggledEnabled: ($, { enabled }) =>
			$.evolve({
				settings: { ...$.model.settings, s3Enabled: enabled },
				dirty: true,
				save: "idle",
			}),
		ChangedText: ($, { name, value }) =>
			$.evolve({
				settings: { ...$.model.settings, [name]: value },
				dirty: true,
				save: "idle",
			}),
		ChangedSchedule: ($, { value }) =>
			$.evolve({
				settings: { ...$.model.settings, s3Schedule: decodeSchedule(value) },
				dirty: true,
				save: "idle",
			}),
		ChangedKeepLast: ($, { value }) =>
			$.evolve({
				settings: {
					...$.model.settings,
					s3KeepLast: Math.max(0, Number(value) || 0),
				},
				dirty: true,
				save: "idle",
			}),
		ClickedSave: ($) =>
			$.model.save === "saving"
				? $.model
				: $.evolve({ save: "saving", error: null }).run(
						SaveBackupSettings.make({ settings: $.model.settings }),
					),
		SucceededSave: ($) => $.evolve({ save: "saved", dirty: false }),
		FailedSave: ($, { error }) => $.evolve({ save: "idle", error }),
		ClickedBackup: ($) =>
			$.model.backup === "running"
				? $.model
				: $.evolve({
						backup: "running",
						backupMessage: "Uploading backup…",
						error: null,
					}).run(TriggerBackup.make()),
		SucceededBackup: ($, { result }) => {
			const lastBackup = new Date(result.timestamp).toLocaleString();
			localStorage.setItem(LAST_BACKUP_KEY, lastBackup);
			return $.evolve({
				lastBackup,
				backup: "success",
				backupMessage: `Backed up to ${result.key} (${kb(result.size)})`,
			});
		},
		FailedBackup: ($, { error }) =>
			$.evolve({ backup: "idle", backupMessage: "", error }),
		SelectedBackup: ($, { key }) =>
			$.evolve({ selectedKey: key, confirmText: "" }),
		ChangedConfirmText: ($, { value }) => $.evolve({ confirmText: value }),
		// Replaces ALL data: only on a selected backup and the typed word.
		ClickedRestore: ($) =>
			$.model.selectedKey === "" ||
			$.model.confirmText !== RESTORE_WORD ||
			$.model.restore !== "idle"
				? $.model
				: $.evolve({
						restore: "running",
						restoreMessage: "Snapshotting current state, then restoring…",
						error: null,
					}).run(RestoreBackup.make({ key: $.model.selectedKey })),
		SucceededRestore: ($, { snapshot }) =>
			$.evolve({
				restore: "done",
				restoreMessage: `Restored (safety snapshot: ${snapshot}). The server is restarting, reloading shortly…`,
			}).run(ReloadWhenServerIsBack.make()),
		FailedRestore: ($, { error }) =>
			$.evolve({ restore: "idle", restoreMessage: "", error }),
	},
	view: (h, model) => {
		const s = model.settings;
		const text = (
			name: typeof TextField.Type,
			label: string,
			type: string,
			placeholder: string,
			prefixHint = false,
		) =>
			h.label.class("settings-field").children(
				h.span.children(label),
				h.input
					.attr("type", type)
					.attr("name", FIELD_NAMES[name])
					.attr("placeholder", placeholder)
					.value(s[name])
					.on("input", ({ value }) =>
						BackupsMessage.ChangedText({ name, value }),
					),
				prefixHint &&
					h.span
						.class("settings-field-hint")
						.children(
							"Saved as ",
							h.code.children(
								`${s.s3Prefix ? `${s.s3Prefix.replace(/\/$/, "")}/` : ""}backup-<timestamp>.zip`,
							),
						),
			);
		const backups = AsyncResult.isSuccess(h.queries.backups)
			? h.queries.backups.value
			: [];
		return h.div.class("settings-modal-body").children(
			h.div.class("settings-section-title").children("Backup to S3"),
			model.error !== null &&
				h.p.class("auth-error").attr("role", "alert").children(model.error),
			h.label.class("settings-toggle-row").children(
				h.input
					.attr("type", "checkbox")
					.attr("name", "s3-enabled")
					.attr("checked", s.s3Enabled ? "" : undefined)
					.on("change", ({ checked }) =>
						BackupsMessage.ToggledEnabled({ enabled: checked }),
					),
				h.span.children("Enable S3 backup"),
			),
			s.s3Enabled &&
				h.div.class("flex flex-col gap-[14px]").children(
					h.div.class("settings-fields").children(
						text(
							"s3Endpoint",
							"Endpoint URL",
							"text",
							"https://s3.amazonaws.com (leave blank for AWS)",
						),
						text("s3Region", "Region", "text", "us-east-1"),
						text("s3Bucket", "Bucket", "text", "my-backup-bucket"),
						text(
							"s3AccessKeyId",
							"Access Key ID",
							"text",
							"AKIAIOSFODNN7EXAMPLE",
						),
						text(
							"s3SecretAccessKey",
							"Secret Access Key",
							"password",
							"••••••••••••••••••••",
						),
						text("s3Prefix", "Key prefix", "text", "backups", true),
						h.label.class("settings-field").children(
							h.span.children("Automatic backup"),
							h.select
								.class("settings-select")
								.attr("name", "s3-backup-schedule")
								.value(s.s3Schedule)
								.on("change", ({ value }) =>
									BackupsMessage.ChangedSchedule({ value }),
								)
								.children(
									Object.entries(BACKUP_SCHEDULE_LABELS).map(([v, label]) =>
										h.option.key(v).attr("value", v).children(label),
									),
								),
						),
						h.label.class("settings-field").children(
							h.span.children("Keep last"),
							h.input
								.attr("type", "number")
								.attr("min", "0")
								.attr("name", "s3-keep-last")
								.value(String(s.s3KeepLast))
								.on("input", ({ value }) =>
									BackupsMessage.ChangedKeepLast({ value }),
								),
							h.span
								.class("settings-field-hint")
								.children(
									"After each backup, older ones beyond this count are deleted from the bucket. Set to ",
									h.code.children("0"),
									" to keep every backup forever.",
								),
						),
					),
					h.div.class("settings-backup-row").children(
						model.backup === "success" &&
							h.span
								.class("settings-backup-msg success")
								.children(model.backupMessage),
						model.backup === "running" &&
							h.span.class("settings-backup-msg").children(model.backupMessage),
						model.backup === "idle" &&
							h.span
								.class("settings-last-backup")
								.children(
									model.lastBackup === null
										? "No backup yet"
										: `Last backup: ${model.lastBackup}`,
								),
						h.button
							.class(buttonClass({ variant: "secondary" }))
							.attr("type", "button")
							.attr("disabled", model.backup === "running" ? "" : undefined)
							.on("click", BackupsMessage.ClickedBackup())
							.children(
								model.backup === "running" ? "Backing up…" : "Backup Now",
							),
					),
					h.div.class("settings-section-title").children("Restore from backup"),
					h.p
						.class("settings-field-hint")
						.children(
							"Replaces ",
							h.strong.children("all"),
							" workspaces and attachments with the contents of the selected backup. A snapshot of the current state is saved to S3 first, then the server restarts.",
						),
					h.div.class("settings-fields").children(
						h.label.class("settings-field").children(
							h.span.children("Backup to restore"),
							h.select
								.class("settings-select")
								.attr("name", "restore-backup")
								.value(model.selectedKey)
								.attr("disabled", model.restore === "running" ? "" : undefined)
								.on("change", ({ value }) =>
									BackupsMessage.SelectedBackup({ key: value }),
								)
								.children(
									h.option
										.attr("value", "")
										.children(
											backups.length ? "Select a backup…" : "No backups found",
										),
									backups.map((b) =>
										h.option
											.key(b.key)
											.attr("value", b.key)
											.children(
												`${new Date(b.lastModified).toLocaleString()} (${kb(b.size)})`,
											),
									),
								),
						),
						model.selectedKey !== "" &&
							h.label.class("settings-field").children(
								h.span.children(
									`Type ${RESTORE_WORD} to confirm overwriting all data`,
								),
								h.input
									.attr("type", "text")
									.value(model.confirmText)
									.on("input", ({ value }) =>
										BackupsMessage.ChangedConfirmText({ value }),
									),
							),
					),
					h.div.class("settings-backup-row").children(
						model.restoreMessage !== "" &&
							h.span
								.class(
									`settings-backup-msg${model.restore === "done" ? " success" : ""}`,
								)
								.children(model.restoreMessage),
						h.button
							.class(buttonClass({ variant: "danger" }))
							.attr("type", "button")
							.attr(
								"disabled",
								model.selectedKey === "" ||
									model.confirmText !== RESTORE_WORD ||
									model.restore !== "idle"
									? ""
									: undefined,
							)
							.on("click", BackupsMessage.ClickedRestore())
							.children(model.restore === "running" ? "Restoring…" : "Restore"),
					),
				),
			h.div.class("settings-modal-actions").children(
				h.button
					.class(buttonClass({ variant: "primary" }))
					.attr("type", "button")
					.attr("disabled", model.save === "saving" ? "" : undefined)
					.on("click", BackupsMessage.ClickedSave())
					.children(
						model.save === "saving"
							? "Saving…"
							: model.save === "saved"
								? "Saved ✓"
								: "Save",
					),
			),
		);
	},
});

export const BackupsPanel = BackupsPanelNoDeps.pipe(
	Component.provide([
		BackupSettings.layer,
		BackupList.layer,
		SaveBackupSettings.layer,
		TriggerBackup.layer,
		RestoreBackup.layer,
		ReloadWhenServerIsBack.layer,
	]),
);
