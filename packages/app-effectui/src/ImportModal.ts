import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { AdminApi } from "./AdminApi.ts";
import { ImportSummary } from "./adminDomain.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import * as kit from "./ui/index.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

export const ImportMessage = UiSchema.TaggedEnum({
	ChoseFiles: { files: Schema.Array(Schema.instanceOf(File)) },
	RemovedFile: {},
	ClickedImport: {},
	SucceededImport: { summary: ImportSummary },
	FailedImport: { error: Schema.String },
	ClickedClose: {},
});

export const ImportEvents = UiSchema.TaggedEnum({ Closed: {} });

export const summaryText = (s: typeof ImportSummary.Type) =>
	`${s.pagesCreated} page(s) and ${s.databasesCreated} database(s) created, ${s.pagesUpdated} page(s) and ${s.databasesUpdated} database(s) updated.`;

export const importedNothing = (s: typeof ImportSummary.Type) =>
	s.pagesCreated + s.pagesUpdated === 0 &&
	s.databasesCreated + s.databasesUpdated === 0;

export class ImportNotion extends Command.Service<ImportNotion>()(
	"notara/ImportNotion",
	{
		args: { workspaceId: Schema.String, file: Schema.instanceOf(File) },
		success: ImportMessage,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const admin = yield* AdminApi;
			return ({ workspaceId, file }) =>
				admin.importNotion(workspaceId, file).pipe(
					Effect.flatMap((summary) =>
						importedNothing(summary)
							? Effect.fail({
									message:
										"Nothing was imported. Make sure the export contains .md, .html, or .csv files.",
								})
							: Effect.succeed(summary),
					),
					Effect.match({
						onSuccess: (summary) => ImportMessage.SucceededImport({ summary }),
						onFailure: (e) => ImportMessage.FailedImport({ error: e.message }),
					}),
				);
		}),
	);
}

// The page lists what was imported through caches the import bypasses: reload
// once the summary has been readable for a moment, as the React app does.
export class ReloadPage extends Command.Service<ReloadPage>()(
	"notara/ReloadPage",
	{},
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			Effect.sleep("500 millis").pipe(
				Effect.andThen(Effect.sync(() => window.location.reload())),
			),
		),
	);
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

// "Mounted = open" (see ui/modal). The File sits in the Model, which is fine
// because nothing here restores from history or hydrates (`restore: false`).
export const ImportModalNoDeps = Html.component({
	name: "ImportModal",
	model: Schema.Struct({
		file: Schema.NullOr(Schema.instanceOf(File)),
		status: Schema.Literals(["idle", "uploading", "success"]),
		message: Schema.String,
	}),
	message: ImportMessage,
	events: ImportEvents,
	reads: {
		toasts: { owner: ToastProvider, optional: true },
		ws: WorkspaceContext,
	},
	restore: false,
}).make({
	init: () => ({ file: null, status: "idle", message: "" }),
	update: {
		// Only a .zip: that is all a Notion export is.
		ChoseFiles: ($, { files: [file] }) =>
			file === undefined || !file.name.endsWith(".zip")
				? $.model
				: $.evolve({ file, status: "idle", message: "" }),
		RemovedFile: ($) => $.evolve({ file: null }),
		ClickedImport: ($) =>
			$.model.file === null || $.model.status === "uploading"
				? $.model
				: $.evolve({
						status: "uploading",
						message: "Uploading and importing…",
					}).run(
						ImportNotion.make({
							workspaceId: $.reads.ws.workspace.id,
							file: $.model.file,
						}),
					),
		SucceededImport: ($, { summary }) =>
			$.evolve({ status: "success", message: summaryText(summary) }).run(
				ReloadPage.make(),
			),
		// As the app: back to the file, the reason in a toast.
		FailedImport: ($, { error }) =>
			$.evolve({ status: "idle", message: "" }).send(
				ToastProvider,
				ToastMessage.Pushed({
					title: "Import failed",
					description: error,
					kind: "error",
				}),
			),
		ClickedClose: ($) =>
			$.model.status === "uploading" ? $.model : $.emit(ImportEvents.Closed()),
	},
	view: (h, model) => {
		const button = (
			variant: "primary" | "secondary",
			label: string,
			message: typeof ImportMessage.Type,
			off = false,
		) =>
			kit
				.button(h, { variant })
				.attr("disabled", off ? "" : undefined)
				.on("click", message)
				.children(label);
		const outcome = (tone: string, mark: string, ...rest: Array<unknown>) =>
			h.div
				.class("flex flex-col items-center gap-3 py-4 text-center")
				.children(
					h.span
						.class(`text-[32px] ${tone}`)
						.attr("aria-hidden", "true")
						.children(mark),
					...(rest as never[]),
				);
		// packages/app's ImportModal: an Ark dialog, so its own shell and paddings.
		return kit.modal(
			h,
			{
				title: "Import Notion export",
				onClose: ImportMessage.ClickedClose(),
				dismissible: model.status !== "uploading",
				look: "import",
			},
			model.status === "idle" &&
				h.div.children(
					h.p
						.class("text-[13.5px] text-text-2 mb-4 leading-relaxed")
						.children(
							"Upload your Notion export ZIP file — no need to extract it.",
						),
					// The label opens the picker, as the app's click-to-browse zone.
					h.label
						.class("import-drop-zone block cursor-pointer")
						.dropTarget({ accepts: ["Files"] })
						.on("drop", ({ files }) => ImportMessage.ChoseFiles({ files }))
						.children(
							kit
								.input(h, { look: "srOnly" })
								.attr("type", "file")
								.attr("name", "import-file")
								.attr("accept", ".zip")
								.attr("aria-label", "Notion export (.zip)")
								.value("")
								.on("change", ({ files }) =>
									ImportMessage.ChoseFiles({ files }),
								),
							model.file === null
								? h.div
										.class("import-drop-prompt")
										.children(
											h.span
												.class("import-drop-icon")
												.attr("aria-hidden", "true")
												.children("📁"),
											h.div.children(
												"Drop your ZIP file here, or ",
												h.strong.children("click to browse"),
											),
										)
								: h.div
										.class("import-file-selected")
										.children(
											h.span
												.class("import-file-icon")
												.attr("aria-hidden", "true")
												.children("📦"),
											h.div.children(
												h.div
													.class("import-file-name")
													.children(model.file.name),
												h.div
													.class("import-file-size")
													.children(mb(model.file.size)),
											),
											kit
												.button(h, { look: "importFileRemove" })
												.attr("aria-label", "Remove file")
												.on("click", ImportMessage.RemovedFile())
												.children("✕"),
										),
						),
					h.div
						.class("flex justify-end gap-2 mt-4")
						.children(
							button("secondary", "Cancel", ImportMessage.ClickedClose()),
							button(
								"primary",
								"Import",
								ImportMessage.ClickedImport(),
								model.file === null,
							),
						),
				),
			model.status === "uploading" &&
				h.div
					.class("flex flex-col items-center gap-3 py-4 text-center")
					.attr("role", "status")
					.attr("aria-busy", "true")
					.children(
						h.div.class(
							"w-8 h-8 border-[3px] border-border-mid border-t-accent rounded-full [animation:spin_0.8s_linear_infinite]",
						),
						h.p.class("text-[13.5px] text-text").children(model.message),
					),
			model.status === "success" &&
				outcome(
					"text-success",
					"✓",
					h.p
						.class("text-[13.5px] text-success")
						.attr("role", "status")
						.children(model.message),
				),
		);
	},
});

export const ImportModal = ImportModalNoDeps.pipe(
	Component.provide([ImportNotion.layer, ReloadPage.layer]),
);
