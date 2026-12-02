import { Router } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Ref, Schema } from "effect";
import { TestClock } from "effect/testing";
import {
	AddCard,
	BoardMessage,
	BoardViewNoDeps,
	MoveCard,
} from "./BoardView.ts";
import {
	DatabaseProvider,
	DatabaseProviderMessage,
	type ViewState,
	viewStateOf,
} from "./DatabaseProvider.ts";
import { DatabaseToolbar, DatabaseView } from "./DatabaseView.ts";
import { DbApi } from "./DbApi.ts";
import type { DatabaseContents, Field, Row } from "./dbDomain.ts";
import {
	AddPropertyMessage,
	AddPropertyNoDeps,
	ColumnHeaderNoDeps,
	ColumnMessage,
	CreateField,
	DeleteField,
	ReorderFields,
	ShowTitleMessage,
	ShowTitleNoDeps,
	TitleHeaderNoDeps,
	TitleMessage,
	UpdateDatabase,
	UpdateField,
	updateTitle,
} from "./dbFields.ts";
import { COMPACT } from "./dbStrip.ts";
import { NotaraApi } from "./NotaraApi.ts";
import {
	GoToRecordPage,
	goToRecordPage,
	RecordPanelMessage,
	RecordPanelNoDeps,
	SaveRecordValue,
} from "./RecordPanel.ts";
import { AppRoute } from "./routes.ts";
import { ShareApi } from "./ShareApi.ts";
import {
	AddRecord,
	RenameRecord,
	SaveCell,
	TableMessage,
	TableViewNoDeps,
} from "./TableView.ts";
import { ToastMessage, ToastProvider } from "./Toaster.ts";
import {
	testWorkspace,
	workspaceScene,
	workspaceStory,
} from "./testWorkspace.ts";
import {
	CreateView,
	DeleteView,
	UpdateView,
	ViewSwitcherMessage,
	ViewSwitcherNoDeps,
} from "./ViewSwitcher.ts";
import { WorkspaceContext } from "./WorkspaceContext.ts";

const field = (
	id: string,
	name: string,
	type: string,
	options: ReadonlyArray<string> | null = null,
): Field => ({
	id,
	name,
	type,
	options,
	relationTargetDbId: type === "relation" ? "people" : null,
	formula: null,
	sortOrder: 0,
});
const status = field("f-status", "Status", "select", ["Todo", "Doing", "Done"]);
const estimate = field("f-est", "Estimate", "number");
const shipped = field("f-ship", "Shipped", "checkbox");
const owner = field("f-owner", "Owner", "relation");

const row = (id: string, title: string, values: Row["values"]): Row => ({
	record: { id, title, pageId: null },
	values,
});
const contents: DatabaseContents = {
	fields: [status, estimate, shipped, owner],
	rows: [
		row("r1", "Ship editor", { Status: "Doing", Estimate: 5, Owner: ["u1"] }),
		row("r2", "Cut cold start", {
			Status: "Todo",
			Estimate: 7,
			Shipped: false,
		}),
		row("r3", "Draft plan", { Status: "Todo", Estimate: 1, Shipped: true }),
	],
	views: [
		{
			id: "v1",
			name: "Grid",
			type: "table",
			groupByFieldId: null,
			config: "{}",
			isDefault: true,
		},
	],
	relationTitles: { u1: "Ada" },
	relationRecords: {
		people: [
			{ id: "u1", title: "Ada" },
			{ id: "u2", title: "Grace" },
		],
	},
};
const members = [{ userId: "m1", name: "Linus", email: "linus@example.com" }];
const database = {
	id: "db1",
	pageId: "p1",
	name: "Tasks",
	titleLabel: "Name",
	titleHidden: false,
	sortOrder: 0,
	isDeleted: false,
	isFavorite: false,
};
const props = { workspaceId: "w1", database };
const state = (over: Partial<ViewState> = {}): ViewState => ({
	viewId: null,
	viewType: "table",
	groupByFieldId: null,
	filters: [],
	sorts: [],
	boardHidden: [],
	openRecordId: null,
	...over,
});
const titles = (s: { all: (l: Locator.Locator) => ReadonlyArray<unknown> }) =>
	s.all(HtmlLocator.role("row")).length;

describe("TableView", () => {
	it.effect("shows every cell type, with the relation's target title", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(TableViewNoDeps, props);
			scene
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.expect(Locator.text("Ship editor"))
				.toExist()
				.expect(Locator.text("Doing"))
				.toExist()
				.expect(Locator.text("Ada"))
				.toExist()
				// Property headers are ColumnHeader children (tested below).
				.expect(Locator.text("5"))
				.toExist();
			// Header, three records, "+ New record", footer.
			assert.strictEqual(titles(scene), 6);
		}),
	);

	it.effect("applies the provider's filters and sorts", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(TableViewNoDeps, props);
			scene
				.shared(
					DatabaseProvider,
					state({
						filters: [{ fieldId: "f-status", operator: "is", value: "Todo" }],
						sorts: [{ fieldId: "f-est", direction: "asc" }],
					}),
				)
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.expect(Locator.text("Ship editor"))
				.toBeAbsent();
			const order = scene
				.all(HtmlLocator.role("row"))
				.map(Locator.textOf)
				.filter(
					(t) => t.includes("Draft plan") || t.includes("Cut cold start"),
				);
			assert.isTrue(order[0]?.includes("Draft plan"));
		}),
	);

	it.effect("a number edit commits on Enter through SaveCell", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(TableViewNoDeps, props);
			scene
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.click(Locator.text("7"))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Edit cell"), "8")
				.fire(HtmlLocator.label("Edit cell"), "keydown", { key: "Enter" })
				.expectExact(
					SaveCell.make({
						workspaceId: "w1",
						recordId: "r2",
						fieldId: "f-est",
						value: "8",
					}),
				)
				.resolve(SaveCell, TableMessage.SucceededWrite());
		}),
	);

	it.effect("a title edit renames the record", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(TableViewNoDeps, props);
			scene
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.click(Locator.text("Draft plan"))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Edit cell"), "Final plan")
				.fire(HtmlLocator.label("Edit cell"), "blur")
				.expectExact(
					RenameRecord.make({
						workspaceId: "w1",
						recordId: "r3",
						title: "Final plan",
					}),
				)
				.resolve(RenameRecord, TableMessage.SucceededWrite());
		}),
	);

	it.effect("a row's checkbox selects and deselects it", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(TableViewNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.expect(HtmlLocator.role("checkbox", { name: "Select Ship editor" }))
				.toBeChecked(false)
				.change(HtmlLocator.label("Select Ship editor"), { checked: true })
				.expect(HtmlLocator.role("checkbox", { name: "Select Ship editor" }))
				.toBeChecked()
				.expect(HtmlLocator.role("checkbox", { name: "Select Draft plan" }))
				.toBeChecked(false)
				.change(HtmlLocator.label("Select Ship editor"), { checked: false })
				.expect(HtmlLocator.role("checkbox", { name: "Select Ship editor" }))
				.toBeChecked(false);
		}),
	);

	it.effect("on a phone: one field at a time, picked from the strip", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(TableViewNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.mediaQuery(COMPACT, true)
				.expect(HtmlLocator.role("table"))
				.toBeAbsent()
				.expect(HtmlLocator.role("tab"))
				.toHaveCount(4)
				.expect(HtmlLocator.role("tab", { name: /Status/ }))
				.toHaveAttribute("aria-selected", "true")
				.expect(Locator.text("field 1/4"))
				.toExist()
				.expect(Locator.text("3 records"))
				.toExist()
				.click(HtmlLocator.role("tab", { name: /Estimate/ }))
				.expect(Locator.text("field 2/4"))
				.toExist()
				.expect(HtmlLocator.role("button", { name: "7" }))
				.toExist()
				// The strip is a tablist: arrows move along it.
				.fire(HtmlLocator.role("tablist"), "keydown", { key: "ArrowRight" })
				.expect(HtmlLocator.role("tab", { name: /Shipped/ }))
				.toHaveAttribute("aria-selected", "true");
		}),
	);

	it.effect("on a phone a value is edited in a sheet, saved on Enter", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(TableViewNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.mediaQuery(COMPACT, true)
				.click(HtmlLocator.role("tab", { name: /Estimate/ }))
				.click(HtmlLocator.role("button", { name: "7" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(HtmlLocator.role("dialog", { name: "Edit Estimate" }))
				.toExist()
				.type(HtmlLocator.label("Edit cell"), "8")
				.fire(HtmlLocator.label("Edit cell"), "keydown", { key: "Enter" })
				.expectExact(
					SaveCell.make({
						workspaceId: "w1",
						recordId: "r2",
						fieldId: "f-est",
						value: "8",
					}),
				)
				.resolve(SaveCell, TableMessage.SucceededWrite())
				.expect(HtmlLocator.role("dialog"))
				.toBeAbsent();
		}),
	);
});

describe("BoardView", () => {
	it.effect("groups by the first select field, options in their order", () =>
		Effect.gen(function* () {
			const scene = yield* workspaceScene(BoardViewNoDeps, props);
			scene
				.shared(DatabaseProvider, state({ viewType: "board" }))
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", []);
			const columns = scene
				.all(Locator.attr("data-column-id"))
				.map((c) => c.attrs?.["data-column-id"]);
			assert.deepStrictEqual(columns, ["Todo", "Doing", "Done"]);
			scene.expect(Locator.text(" (2)")).toExist();
		}),
	);

	it.effect("a card leaves out the provider's hidden fields", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BoardViewNoDeps, props))
				.shared(
					DatabaseProvider,
					state({ viewType: "board", boardHidden: ["f-est"] }),
				)
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.expect(Locator.text("Owner", { exact: true }))
				.toExist()
				.expect(Locator.text("Estimate", { exact: true }))
				.toBeAbsent();
		}),
	);

	it.effect("a card dropped on a column takes its value", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(BoardViewNoDeps, props);
			story
				.shared(DatabaseProvider, state({ viewType: "board" }))
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.send(BoardMessage.DroppedCard({ recordId: "r2", column: "Done" }))
				.expectExact(
					MoveCard.make({
						workspaceId: "w1",
						recordId: "r2",
						fieldId: "f-status",
						value: "Done",
					}),
				)
				.resolve(MoveCard, BoardMessage.SucceededWrite());
		}),
	);

	it.effect("a card's ↗ opens its record", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BoardViewNoDeps, props))
				.shared(DatabaseProvider, state({ viewType: "board" }))
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.click(HtmlLocator.role("button", { name: "Open Ship editor" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId: "r1" }),
				);
		}),
	);

	it.effect("+ New in a column creates a record with the column's value", () =>
		Effect.gen(function* () {
			const story = yield* workspaceStory(BoardViewNoDeps, props);
			story
				.shared(DatabaseProvider, state({ viewType: "board" }))
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.send(BoardMessage.ClickedNewCard({ column: "Doing" }))
				.expectExact(
					AddCard.make({
						workspaceId: "w1",
						databaseId: "db1",
						initial: { fieldId: "f-status", value: "Doing" },
					}),
				)
				.resolve(AddCard, BoardMessage.SucceededWrite());
		}),
	);

	it.effect("on a phone: one group at a time; + New adds to it", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(BoardViewNoDeps, props))
				.shared(DatabaseProvider, state({ viewType: "board" }))
				.loaded("contents", contents)
				.loaded("members", members)
				.loaded("pages", [])
				.mediaQuery(COMPACT, true)
				.expect(HtmlLocator.role("tablist", { name: "Status" }))
				.toExist()
				.expect(HtmlLocator.role("tab", { name: "Todo2" }))
				.toHaveAttribute("aria-selected", "true")
				.expect(Locator.text("2 cards"))
				.toExist()
				.click(HtmlLocator.role("tab", { name: "Doing1" }))
				.expect(Locator.text("Ship editor"))
				.toExist()
				.expect(Locator.text("Cut cold start"))
				.toBeAbsent()
				.click(HtmlLocator.role("button", { name: "+ New" }))
				.expectExact(
					AddCard.make({
						workspaceId: "w1",
						databaseId: "db1",
						initial: { fieldId: "f-status", value: "Doing" },
					}),
				)
				.resolve(AddCard, BoardMessage.SucceededWrite());
		}),
	);
});

describe("TableView editors", () => {
	const table = () =>
		workspaceScene(TableViewNoDeps, props).pipe(
			Effect.map((scene) =>
				scene
					.shared(DatabaseProvider, state())
					.loaded("contents", contents)
					.loaded("members", members)
					.loaded("pages", []),
			),
		);

	it.effect("a relation cell picks from the target's records", () =>
		Effect.gen(function* () {
			(yield* table())
				.click(Locator.text("Ada"))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(HtmlLocator.role("option", { name: "Ada" }))
				.toHaveAttribute("aria-selected", "true")
				.click(HtmlLocator.role("option", { name: "Grace" }))
				.expectExact(
					SaveCell.make({
						workspaceId: "w1",
						recordId: "r1",
						fieldId: "f-owner",
						value: JSON.stringify(["u1", "u2"]),
					}),
				)
				.resolve(SaveCell, TableMessage.SucceededWrite())
				.expect(HtmlLocator.role("listbox"))
				.toBeAbsent();
		}),
	);

	it.effect("a select creates an option, then takes it", () =>
		Effect.gen(function* () {
			(yield* table())
				.click(Locator.text("Doing"))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Edit Status"), "Blocked")
				.expect(HtmlLocator.role("option", { name: /Create/ }))
				.toExist()
				// The cursor is on "Create" (the only row left); Enter takes it.
				.fire(HtmlLocator.label("Edit Status"), "keydown", { key: "Enter" })
				.expectExact(
					SaveCell.make({
						workspaceId: "w1",
						recordId: "r1",
						fieldId: "f-status",
						value: "Blocked",
						options: ["Todo", "Doing", "Done", "Blocked"],
					}),
				)
				.resolve(SaveCell, TableMessage.SucceededWrite());
		}),
	);

	it.effect("+ New record opens the record it created", () =>
		Effect.gen(function* () {
			(yield* table())
				.click(HtmlLocator.role("button", { name: "+ New record" }))
				.expectExact(AddRecord.make({ workspaceId: "w1", databaseId: "db1" }))
				.resolve(AddRecord, TableMessage.CreatedRecord({ recordId: "r9" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId: "r9" }),
				);
		}),
	);

	it.effect("a record with a page: its 📄 opens the page", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(TableViewNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", {
					...contents,
					rows: [
						{
							...contents.rows[0]!,
							record: { ...contents.rows[0]!.record, pageId: "pg1" },
						},
					],
				})
				.loaded("members", members)
				.loaded("pages", [])
				.expect(HtmlLocator.role("button", { name: "Open Ship editor" }))
				.toHaveText("📄")
				.click(HtmlLocator.role("button", { name: "Open Ship editor" }))
				.expectExact(
					goToRecordPage<typeof TableMessage.Type>(
						{ workspaceId: "w1", recordId: "r1", pageId: "pg1" },
						(route) => TableMessage.OpenedPage(route),
						(reason) => TableMessage.FailedWrite({ reason }),
					),
				)
				.resolve(GoToRecordPage, { slug: "acme", pageId: "pg1" })
				.expectExact(
					Router.Push.make({
						route: AppRoute.Page({ params: { slug: "acme", pageId: "pg1" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
		}),
	);

	it.effect("a row's ↗ opens its record", () =>
		Effect.gen(function* () {
			(yield* table())
				.click(HtmlLocator.role("button", { name: "Open Draft plan" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.OpenedRecord({ recordId: "r3" }),
				);
		}),
	);
});

describe("ColumnHeader", () => {
	const header = () =>
		workspaceScene(ColumnHeaderNoDeps, {
			...props,
			field: status,
			order: [status.id],
		}).pipe(Effect.map((scene) => scene.shared(DatabaseProvider, state())));

	it.effect("Rename writes the new name on Enter", () =>
		Effect.gen(function* () {
			(yield* header())
				.click(HtmlLocator.role("button", { name: "Status menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Rename" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Property name"), "State")
				.fire(HtmlLocator.label("Property name"), "keydown", { key: "Enter" })
				.expectExact(
					UpdateField.make({
						workspaceId: "w1",
						fieldId: "f-status",
						patch: { name: "State" },
					}),
				)
				.resolve(UpdateField, ColumnMessage.SucceededWrite())
				.expect(HtmlLocator.role("menu"))
				.toBeAbsent();
		}),
	);

	it.effect("the type row changes the property's type", () =>
		Effect.gen(function* () {
			(yield* header())
				.click(HtmlLocator.role("button", { name: "Status menu" }))
				.click(HtmlLocator.role("menuitem", { name: /Select/ }))
				.expect(HtmlLocator.role("menuitemradio", { name: /Select/ }))
				.toHaveAttribute("aria-checked", "true")
				.click(HtmlLocator.role("menuitemradio", { name: /Multi-select/ }))
				.expectExact(
					UpdateField.make({
						workspaceId: "w1",
						fieldId: "f-status",
						patch: { type: "multiSelect" },
					}),
				)
				.resolve(UpdateField, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("Edit options adds, removes and reorders options", () =>
		Effect.gen(function* () {
			(yield* header())
				.click(HtmlLocator.role("button", { name: "Status menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Edit options" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Add option"), "Blocked")
				.fire(HtmlLocator.label("Add option"), "keydown", { key: "Enter" })
				.expectExact(
					UpdateField.make({
						workspaceId: "w1",
						fieldId: "f-status",
						patch: { options: ["Todo", "Doing", "Done", "Blocked"] },
					}),
				)
				.resolve(UpdateField, ColumnMessage.SucceededWrite())
				.click(HtmlLocator.role("button", { name: "Remove Doing" }))
				.expectExact(
					UpdateField.make({
						workspaceId: "w1",
						fieldId: "f-status",
						patch: { options: ["Todo", "Done"] },
					}),
				)
				.resolve(UpdateField, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("an option dropped on another moves in front of it", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(ColumnHeaderNoDeps, {
				...props,
				field: status,
				order: [status.id],
			}))
				.shared(DatabaseProvider, state())
				.send(ColumnMessage.DroppedOption({ option: "Done", before: "Todo" }))
				.expectExact(
					UpdateField.make({
						workspaceId: "w1",
						fieldId: "f-status",
						patch: { options: ["Done", "Todo", "Doing"] },
					}),
				)
				.resolve(UpdateField, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("Edit formula saves on Cmd+Enter", () =>
		Effect.gen(function* () {
			const total = { ...field("f-total", "Total", "formula"), formula: "1" };
			(yield* workspaceScene(ColumnHeaderNoDeps, {
				...props,
				field: total,
				order: [total.id],
			}))
				.shared(DatabaseProvider, state())
				.click(HtmlLocator.role("button", { name: "Total menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Edit formula" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(HtmlLocator.label("Formula"))
				.toHaveValue("1")
				.type(HtmlLocator.label("Formula"), 'prop("Estimate") * 2')
				.fire(HtmlLocator.label("Formula"), "keydown", {
					key: "Enter",
					meta: true,
				})
				.expectExact(
					UpdateField.make({
						workspaceId: "w1",
						fieldId: "f-total",
						patch: { formula: 'prop("Estimate") * 2' },
					}),
				)
				.resolve(UpdateField, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("Delete deletes the property", () =>
		Effect.gen(function* () {
			(yield* header())
				.click(HtmlLocator.role("button", { name: "Status menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Delete" }))
				.expectExact(
					DeleteField.make({ workspaceId: "w1", fieldId: "f-status" }),
				)
				.resolve(DeleteField, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("a label click sorts by the column, replacing other sorts", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ColumnHeaderNoDeps, {
				...props,
				field: status,
				order: [status.id],
			}))
				.shared(
					DatabaseProvider,
					state({ sorts: [{ fieldId: "f-est", direction: "asc" }] }),
				)
				.click(HtmlLocator.role("button", { name: /^\S+Status$/ }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.RemovedSort({ index: 0 }),
				)
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.AddedSort({
						sort: { fieldId: "f-status", direction: "asc" },
					}),
				);
		}),
	);
});

describe("column reorder", () => {
	const order = ["f-status", "f-est", "f-ship", "f-owner"];
	const header = (fieldId: string) =>
		workspaceStory(ColumnHeaderNoDeps, {
			...props,
			field: contents.fields.find((f) => f.id === fieldId)!,
			order,
		}).pipe(Effect.map((s) => s.shared(DatabaseProvider, state())));

	it.effect("dropping a column on another saves the whole order", () =>
		Effect.gen(function* () {
			// Dragged right: it lands after the column it was dropped on.
			(yield* header("f-ship"))
				.send(ColumnMessage.DroppedColumn({ column: "f-status" }))
				.expectExact(
					ReorderFields.make({
						workspaceId: "w1",
						databaseId: "db1",
						fieldIds: ["f-est", "f-ship", "f-status", "f-owner"],
					}),
				)
				.resolve(ReorderFields, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("dragged left, it lands before the column it was dropped on", () =>
		Effect.gen(function* () {
			(yield* header("f-est"))
				.send(ColumnMessage.DroppedColumn({ column: "f-owner" }))
				.expectExact(
					ReorderFields.make({
						workspaceId: "w1",
						databaseId: "db1",
						fieldIds: ["f-status", "f-owner", "f-est", "f-ship"],
					}),
				)
				.resolve(ReorderFields, ColumnMessage.SucceededWrite());
		}),
	);

	it.effect("dropping a column on itself writes nothing", () =>
		Effect.gen(function* () {
			(yield* header("f-est"))
				.send(ColumnMessage.DroppedColumn({ column: "f-est" }))
				.expectNone();
		}),
	);

	it.effect("the grip is a drag source titled Drag to reorder", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ColumnHeaderNoDeps, {
				...props,
				field: status,
				order: [status.id],
			}))
				.shared(DatabaseProvider, state())
				.expect(Locator.text("⋮⋮"))
				.toHaveAttribute("draggable", "true")
				.expect(Locator.text("⋮⋮"))
				.toHaveAttribute("title", "Drag to reorder");
		}),
	);

	it.effect("a failed save says so in a toast", () =>
		Effect.gen(function* () {
			(yield* header("f-est"))
				.shared(ToastProvider, { toasts: [] })
				.send(ColumnMessage.FailedWrite({ reason: "offline" }))
				.sent(
					ToastProvider,
					ToastMessage.Pushed({
						title: "Couldn't change the property: offline",
						kind: "error",
					}),
				);
		}),
	);
});

describe("TitleHeader", () => {
	const title = (over: Partial<typeof database> = {}) =>
		workspaceScene(TitleHeaderNoDeps, {
			...props,
			database: { ...database, ...over },
		});

	it.effect("the menu offers Rename and Hide", () =>
		Effect.gen(function* () {
			(yield* title())
				.expect(HtmlLocator.role("menu"))
				.toBeAbsent()
				.click(HtmlLocator.role("button", { name: "Name menu" }))
				.expect(HtmlLocator.role("menuitem", { name: "Rename column" }))
				.toExist()
				.expect(HtmlLocator.role("menuitem", { name: "Hide column" }))
				.toExist();
		}),
	);

	it.effect("Rename writes the new label on Enter", () =>
		Effect.gen(function* () {
			(yield* title())
				.click(HtmlLocator.role("button", { name: "Name menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Rename column" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(HtmlLocator.label("Column name"))
				.toHaveValue("Name")
				.type(HtmlLocator.label("Column name"), "Task")
				.fire(HtmlLocator.label("Column name"), "keydown", { key: "Enter" })
				.expectExact(
					updateTitle<typeof TitleMessage.Type>(
						{
							workspaceId: "w1",
							databaseId: "db1",
							patch: { titleLabel: "Task" },
						},
						TitleMessage.SucceededWrite(),
						(reason) => TitleMessage.FailedWrite({ reason }),
					),
				)
				.resolve(UpdateDatabase, undefined);
		}),
	);

	it.effect("an empty or unchanged label writes nothing", () =>
		Effect.gen(function* () {
			(yield* title())
				.click(HtmlLocator.role("button", { name: "Name menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Rename column" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Column name"), "   ")
				.fire(HtmlLocator.label("Column name"), "keydown", { key: "Enter" })
				.expect(HtmlLocator.label("Column name"))
				.toBeAbsent();
		}),
	);

	it.effect("Hide column hides the title", () =>
		Effect.gen(function* () {
			(yield* title())
				.click(HtmlLocator.role("button", { name: "Name menu" }))
				.click(HtmlLocator.role("menuitem", { name: "Hide column" }))
				.expectExact(
					updateTitle<typeof TitleMessage.Type>(
						{
							workspaceId: "w1",
							databaseId: "db1",
							patch: { titleHidden: true },
						},
						TitleMessage.SucceededWrite(),
						(reason) => TitleMessage.FailedWrite({ reason }),
					),
				)
				.resolve(UpdateDatabase, undefined)
				.expect(HtmlLocator.role("menu"))
				.toBeAbsent();
		}),
	);

	it.effect("a failed write says so in a toast", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(TitleHeaderNoDeps, props))
				.shared(ToastProvider, { toasts: [] })
				.send(TitleMessage.FailedWrite({ reason: "offline" }))
				.sent(
					ToastProvider,
					ToastMessage.Pushed({
						title: "Couldn't change the column: offline",
						kind: "error",
					}),
				);
		}),
	);
});

describe("ShowTitle", () => {
	it.effect("brings the hidden title back, under its label", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ShowTitleNoDeps, {
				...props,
				database: { ...database, titleLabel: "Task", titleHidden: true },
			}))
				.click(HtmlLocator.role("button", { name: "Show Task column" }))
				.expectExact(
					updateTitle<typeof ShowTitleMessage.Type>(
						{
							workspaceId: "w1",
							databaseId: "db1",
							patch: { titleHidden: false },
						},
						ShowTitleMessage.SucceededWrite(),
						(reason) => ShowTitleMessage.FailedWrite({ reason }),
					),
				)
				.resolve(UpdateDatabase, undefined);
		}),
	);

	it.effect("a failed write says so in a toast", () =>
		Effect.gen(function* () {
			(yield* workspaceStory(ShowTitleNoDeps, props))
				.shared(ToastProvider, { toasts: [] })
				.send(ShowTitleMessage.FailedWrite({ reason: "offline" }))
				.sent(
					ToastProvider,
					ToastMessage.Pushed({
						title: "Couldn't show the column: offline",
						kind: "error",
					}),
				);
		}),
	);
});

describe("page chip", () => {
	const pageField = field("f-doc", "Doc", "page");
	const table = () =>
		workspaceScene(TableViewNoDeps, props).pipe(
			Effect.map((scene) =>
				scene
					.shared(DatabaseProvider, state())
					.loaded("contents", {
						...contents,
						fields: [pageField],
						rows: [row("r1", "Ship editor", { Doc: ["pg1"] })],
					})
					.loaded("members", [])
					.loaded("pages", [
						{
							id: "pg1",
							title: "Spec",
							icon: null,
							parentId: null,
							sortOrder: 0,
							isDeleted: false,
							isFavorite: false,
						},
					]),
			),
		);

	it.effect("Cmd-click opens the page", () =>
		Effect.gen(function* () {
			(yield* table())
				.fire(Locator.text("Spec"), "click", { meta: true })
				.expectExact(
					goToRecordPage<typeof TableMessage.Type>(
						{ workspaceId: "w1", recordId: "r1", pageId: "pg1" },
						(route) => TableMessage.OpenedPage(route),
						(reason) => TableMessage.FailedWrite({ reason }),
					),
				)
				.resolve(GoToRecordPage, { slug: "acme", pageId: "pg1" })
				.expectExact(
					Router.Push.make({
						route: AppRoute.Page({ params: { slug: "acme", pageId: "pg1" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
		}),
	);

	it.effect("a plain click still edits the cell", () =>
		Effect.gen(function* () {
			(yield* table())
				.click(Locator.text("Spec"))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(HtmlLocator.role("listbox"))
				.toExist();
		}),
	);
});

describe("AddProperty", () => {
	it.effect("creates a select property with its options", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(AddPropertyNoDeps, props))
				.loaded("databases", [])
				.loaded("pages", [])
				.click(HtmlLocator.role("button", { name: "Add property" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(HtmlLocator.role("button", { name: "Create" }))
				.toHaveAttribute("disabled", "")
				.type(HtmlLocator.label("Property name"), "Priority")
				.click(HtmlLocator.role("radio", { name: /^◆Select/ }))
				.type(HtmlLocator.label("Add option"), "P1")
				.fire(HtmlLocator.label("Add option"), "keydown", { key: "Enter" })
				.expect(Locator.text("P1"))
				.toExist()
				.click(HtmlLocator.role("button", { name: "Create" }))
				.expectExact(
					CreateField.make({
						workspaceId: "w1",
						databaseId: "db1",
						field: {
							name: "Priority",
							type: "select",
							options: ["P1"],
							relationTargetDbId: null,
							formula: null,
						},
					}),
				)
				.resolve(CreateField, AddPropertyMessage.SucceededWrite())
				.expect(HtmlLocator.role("dialog"))
				.toBeAbsent();
		}),
	);
});

describe("RecordPanel", () => {
	const who = field("f-who", "Who", "people");
	const panel = () =>
		workspaceScene(RecordPanelNoDeps, { ...props, recordId: "r2" }).pipe(
			Effect.map((scene) =>
				scene
					.shared(DatabaseProvider, state({ openRecordId: "r2" }))
					.loaded("contents", {
						...contents,
						fields: [...contents.fields, who],
					})
					.loaded("members", members)
					.loaded("pages", []),
			),
		);

	it.effect("shows the record and saves a typed value on Enter", () =>
		Effect.gen(function* () {
			(yield* panel())
				.expect(HtmlLocator.role("textbox", { name: "Record title" }))
				.toHaveValue("Cut cold start")
				.click(HtmlLocator.role("button", { name: "Edit Estimate" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("Edit Estimate"), "9")
				.fire(HtmlLocator.label("Edit Estimate"), "keydown", { key: "Enter" })
				.expectExact(
					SaveRecordValue.make({
						workspaceId: "w1",
						recordId: "r2",
						fieldId: "f-est",
						value: "9",
					}),
				)
				.resolve(SaveRecordValue, RecordPanelMessage.SucceededWrite());
		}),
	);

	it.effect("a people property picks a member", () =>
		Effect.gen(function* () {
			(yield* panel())
				.click(HtmlLocator.role("button", { name: "Edit Who" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.click(HtmlLocator.role("option", { name: /Linus/ }))
				.expectExact(
					SaveRecordValue.make({
						workspaceId: "w1",
						recordId: "r2",
						fieldId: "f-who",
						value: JSON.stringify(["m1"]),
					}),
				)
				.resolve(SaveRecordValue, RecordPanelMessage.SucceededWrite());
		}),
	);

	it.effect("Open as page creates the page, goes there, closes the panel", () =>
		Effect.gen(function* () {
			(yield* panel())
				.click(HtmlLocator.role("button", { name: "↗ Open as page" }))
				.expectExact(
					goToRecordPage<typeof RecordPanelMessage.Type>(
						{ workspaceId: "w1", recordId: "r2", pageId: null },
						(route) => RecordPanelMessage.OpenedPage(route),
						(reason) => RecordPanelMessage.FailedWrite({ reason }),
					),
				)
				.resolve(GoToRecordPage, { slug: "acme", pageId: "pg2" })
				.sent(DatabaseProvider, DatabaseProviderMessage.ClosedRecord())
				.expectExact(
					Router.Push.make({
						route: AppRoute.Page({ params: { slug: "acme", pageId: "pg2" } }),
					}),
				)
				.resolve(Router.Push, "navigated");
		}),
	);

	it.effect("Escape closes the panel", () =>
		Effect.gen(function* () {
			(yield* panel())
				.fire(HtmlLocator.role("dialog", { name: "Record details" }), "cancel")
				.sent(DatabaseProvider, DatabaseProviderMessage.ClosedRecord());
		}),
	);
});

describe("DatabaseToolbar", () => {
	it.effect(
		"Filter asks for a filter on the first field, at its first option",
		() =>
			Effect.gen(function* () {
				const scene = yield* workspaceScene(DatabaseToolbar, props);
				scene
					.shared(DatabaseProvider, state())
					.loaded("contents", contents)
					.click(HtmlLocator.role("button", { name: "Filter" }))
					.sent(
						DatabaseProvider,
						DatabaseProviderMessage.AddedFilter({
							filter: { fieldId: "f-status", operator: "is", value: "Todo" },
						}),
					);
			}),
	);
});

describe("DatabaseToolbar Fields", () => {
	it.effect("the board's Fields menu toggles a card field", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(DatabaseToolbar, props))
				.shared(
					DatabaseProvider,
					state({ viewType: "board", boardHidden: ["f-ship"] }),
				)
				.loaded("contents", contents)
				.click(HtmlLocator.role("button", { name: "Fields (1 hidden)" }))
				// The group-by field (Status) is not a card field.
				.expect(HtmlLocator.label("Status"))
				.toBeAbsent()
				.change(HtmlLocator.label("Estimate"), { checked: false })
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.ToggledField({ fieldId: "f-est" }),
				);
		}),
	);

	it.effect("the table has no Fields menu", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(DatabaseToolbar, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.expect(HtmlLocator.role("button", { name: /^Fields/ }))
				.toBeAbsent();
		}),
	);
});

describe("ViewSwitcher", () => {
	const grid = contents.views[0]!;
	const filter = {
		fieldId: "f-status",
		operator: "is",
		value: "Todo",
	} as const;

	it.effect("Save as view stores the working state, then switches to it", () =>
		Effect.gen(function* () {
			const created = { ...grid, id: "v2", name: "Todo", isDefault: false };
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(
					DatabaseProvider,
					state({
						viewType: "board",
						filters: [filter],
						boardHidden: ["f-est"],
					}),
				)
				.loaded("contents", contents)
				.click(Locator.attr("title", "Switch view"))
				.click(HtmlLocator.role("menuitem", { name: "Save as view" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("View name"), "Todo")
				.fire(HtmlLocator.label("View name"), "keydown", { key: "Enter" })
				.expectExact(
					CreateView.make({
						workspaceId: "w1",
						databaseId: "db1",
						view: {
							name: "Todo",
							type: "board",
							groupByFieldId: null,
							config: JSON.stringify({
								filters: [filter],
								sorts: [],
								boardHidden: ["f-est"],
							}),
						},
					}),
				)
				.resolve(CreateView, ViewSwitcherMessage.CreatedView({ view: created }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.PickedView({ view: created }),
				);
		}),
	);

	// jsdom draws no CSS: check what reveals a row's ★/✏/🗑 strip. An unnamed
	// group-focus-within also matches the editor block's .group, so typing in
	// Save as view lit every row (NOT-222).
	const classed = (re: RegExp): Locator.Locator => ({
		description: `class ~ ${re}`,
		all: (root) =>
			Locator.all(root, Locator.attr("class")).filter((n) =>
				re.test(n.attrs?.class ?? ""),
			),
	});
	it.effect("a row's actions show on its own hover or focus only", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.click(Locator.attr("title", "Switch view"))
				.click(HtmlLocator.role("menuitem", { name: "Save as view" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(classed(/(^|\s)group-(hover|focus-within):/))
				.toBeAbsent()
				.expect(classed(/group-focus-within\/view:flex/))
				.toHaveCount(contents.views.length);
		}),
	);

	it.effect("a changed view shows the dot; Save writes it back", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(DatabaseProvider, state({ viewId: "v1", filters: [filter] }))
				.loaded("contents", contents)
				.expect(Locator.attr("title", "Unsaved changes"))
				.toExist()
				.click(HtmlLocator.role("button", { name: /Grid/ }))
				.click(HtmlLocator.role("menuitem", { name: "Save" }))
				.expectExact(
					UpdateView.make({
						workspaceId: "w1",
						id: "v1",
						patch: {
							config: JSON.stringify({
								filters: [filter],
								sorts: [],
								boardHidden: [],
							}),
							groupByFieldId: null,
							type: "table",
						},
					}),
				)
				.resolve(UpdateView, ViewSwitcherMessage.SucceededWrite());
		}),
	);

	it.effect("Reset re-applies the saved view", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(
					DatabaseProvider,
					state({ viewId: "v1", boardHidden: ["f-est"] }),
				)
				.loaded("contents", contents)
				.click(HtmlLocator.role("button", { name: /Grid/ }))
				.click(HtmlLocator.role("menuitem", { name: "Reset" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.PickedView({ view: grid }),
				);
		}),
	);

	it.effect("rename writes the new name on Enter", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", contents)
				.click(Locator.attr("title", "Switch view"))
				.click(HtmlLocator.role("menuitem", { name: "Rename view Grid" }))
				.resolve(HtmlCommand.Focus, { found: true })
				.type(HtmlLocator.label("View name"), "Board")
				.fire(HtmlLocator.label("View name"), "keydown", { key: "Enter" })
				.expectExact(
					UpdateView.make({
						workspaceId: "w1",
						id: "v1",
						patch: { name: "Board" },
					}),
				)
				.resolve(UpdateView, ViewSwitcherMessage.SucceededWrite());
		}),
	);

	it.effect("deleting the active view asks once, then drops to All", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(DatabaseProvider, state({ viewId: "v1" }))
				.loaded("contents", contents)
				.click(HtmlLocator.role("button", { name: /Grid/ }))
				.click(HtmlLocator.role("menuitem", { name: "Delete view Grid…" }))
				.click(HtmlLocator.role("menuitem", { name: "Delete view Grid" }))
				.expectExact(DeleteView.make({ workspaceId: "w1", id: "v1" }))
				.sent(
					DatabaseProvider,
					DatabaseProviderMessage.PickedView({ view: null }),
				)
				.resolve(DeleteView, ViewSwitcherMessage.SucceededWrite());
		}),
	);

	it.effect("the star makes a view the default", () =>
		Effect.gen(function* () {
			(yield* workspaceScene(ViewSwitcherNoDeps, props))
				.shared(DatabaseProvider, state())
				.loaded("contents", {
					...contents,
					views: [{ ...grid, isDefault: false }],
				})
				.click(Locator.attr("title", "Switch view"))
				.click(
					HtmlLocator.role("menuitem", { name: "Set as default view: Grid" }),
				)
				.expectExact(
					UpdateView.make({
						workspaceId: "w1",
						id: "v1",
						patch: { isDefault: true },
					}),
				)
				.resolve(UpdateView, ViewSwitcherMessage.SucceededWrite());
		}),
	);
});

describe("DatabaseProvider", () => {
	it("reads the board's hidden fields from the saved view", () => {
		const view = viewStateOf({
			...contents.views[0]!,
			config: JSON.stringify({ boardHidden: ["f-est"] }),
		});
		assert.deepStrictEqual(view.boardHidden, ["f-est"]);
	});

	it("starts from the saved view, old sort spelling included", () => {
		const view = viewStateOf({
			...contents.views[0]!,
			config: JSON.stringify({ sorts: [{ fieldId: "f-est", order: "desc" }] }),
		});
		assert.deepStrictEqual(view.sorts, [
			{ fieldId: "f-est", direction: "desc" },
		]);
		assert.strictEqual(view.viewId, "v1");
		assert.strictEqual(view.viewType, "table");
	});
});

// The whole stack against a fake DbApi: queries, provider, views, commands.
const FakeDb = Effect.gen(function* () {
	const rows = yield* Ref.make(contents.rows);
	const views = yield* Ref.make(contents.views);
	return Layer.succeed(
		DbApi,
		DbApi.of({
			pageDatabases: () => Effect.succeed([database]),
			contents: () =>
				Effect.map(
					Effect.all([Ref.get(rows), Ref.get(views)]),
					([rows, views]) => ({ ...contents, rows, views }),
				),
			setValue: (_w, recordId, fieldId, value) =>
				Ref.update(rows, (rs) =>
					rs.map((r) =>
						r.record.id !== recordId
							? r
							: {
									...r,
									values: {
										...r.values,
										[contents.fields.find((f) => f.id === fieldId)!.name]:
											fieldId === "f-est" ? Number(value) : value,
									},
								},
					),
				),
			createRecord: () =>
				Ref.update(rows, (rs) => [...rs, row("r-new", "", {})]).pipe(
					Effect.as("r-new"),
				),
			renameRecord: () => Effect.void,
			allDatabases: () => Effect.succeed([database]),
			createDatabase: () => Effect.void,
			deleteDatabase: () => Effect.void,
			createField: () => Effect.void,
			updateField: () => Effect.void,
			deleteField: () => Effect.void,
			reorderFields: () => Effect.void,
			updateDatabase: () => Effect.void,
			openRecordAsPage: () => Effect.succeed("page-new"),
			createView: (_w, _db, view) => {
				const saved = { ...view, id: "v-new", isDefault: false };
				return Ref.update(views, (vs) => [...vs, saved]).pipe(Effect.as(saved));
			},
			updateView: (_w, id, patch) =>
				Ref.update(views, (vs) =>
					vs.map((v) => (v.id === id ? ({ ...v, ...patch } as typeof v) : v)),
				),
			deleteView: (_w, id) =>
				Ref.update(views, (vs) => vs.filter((v) => v.id !== id)),
		}),
	);
});

// The people and page editors' lists; the Play test doesn't open them.
const FakeLists = Layer.mergeAll(
	Layer.succeed(
		ShareApi,
		ShareApi.of({ members: () => Effect.succeed([]) } as never),
	),
	Layer.succeed(
		NotaraApi,
		NotaraApi.of({ pages: () => Effect.succeed([]) } as never),
	),
);

// The ref Commands (focusing a cell editor) need an HTML host; TestHost is not one.
const FakeHtmlHost = Layer.succeed(
	Html.Host,
	Html.Host.of({
		focus: () => {},
		blur: () => {},
		scrollIntoView: () => {},
		measure: () => ({
			x: 0,
			y: 0,
			width: 0,
			height: 0,
			top: 0,
			right: 0,
			bottom: 0,
			left: 0,
		}),
		select: () => {},
		requestSubmit: () => false,
		showPicker: () => false,
	}),
);

// Play mounts one component and cannot share a value: this one holds the
// workspace context the headers read.
const DatabaseInWorkspace = Html.component({
	name: "DatabaseInWorkspace",
	props: Schema.Struct({
		workspaceId: Schema.String,
		pageId: Schema.String,
		databaseId: Schema.String,
	}),
	model: Schema.Null,
	message: Schema.Never,
}).make({
	init: () => null,
	update: ($) => $.model,
	view: (h) => {
		const { workspace, origin } = testWorkspace();
		return WorkspaceContext(h, {
			props: { workspace, origin },
			view: () => DatabaseView(h, { props: h.props }),
		});
	},
});

it.layer(
	Layer.unwrap(
		Effect.map(FakeDb, (db) =>
			Layer.mergeAll(
				TestHost.layer(),
				FakeHtmlHost,
				db,
				FakeLists,
				Router.memory({ routes: AppRoute, url: "/w/acme/p/p1" }),
			),
		),
	),
	{ buildPerTest: true },
)("DatabaseView (Play)", (it) => {
	it.effect("renders the table, switches to the board, edits a cell", () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(DatabaseInWorkspace, {
				workspaceId: "w1",
				pageId: "p1",
				databaseId: "db1",
			});
			yield* TestClock.adjust("1 second");
			yield* play.expect(Locator.text("Cut cold start")).toExist();
			yield* play.expect(Locator.text("TASKS")).toBeAbsent();
			yield* play.expect(Locator.text("Tasks")).toExist();

			yield* play.click(Locator.text("7"));
			yield* TestClock.adjust("1 second");
			yield* play.type(HtmlLocator.label("Edit cell"), "8");
			yield* play.fire(HtmlLocator.label("Edit cell"), "keydown", {
				key: "Enter",
			});
			yield* TestClock.adjust("1 second");
			yield* play.expect(Locator.text("8")).toExist();

			yield* play.click(HtmlLocator.role("tab", { name: "Board" }));
			yield* TestClock.adjust("1 second");
			yield* play.expect(Locator.attr("data-column-id", "Doing")).toExist();
		}),
	);

	it.effect("hidden card fields persist with a saved view", () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(DatabaseInWorkspace, {
				workspaceId: "w1",
				pageId: "p1",
				databaseId: "db1",
			});
			const estimateOnCards = () =>
				play.expect(Locator.text("Estimate", { exact: true }));
			yield* TestClock.adjust("1 second");
			yield* play.click(HtmlLocator.role("tab", { name: "Board" }));
			yield* TestClock.adjust("1 second");
			yield* estimateOnCards().toExist();

			yield* play.click(HtmlLocator.role("button", { name: "Fields" }));
			yield* play.change(HtmlLocator.label("Estimate"), { checked: false });
			yield* play.click(
				HtmlLocator.role("button", { name: "Fields (1 hidden)" }),
			);
			yield* TestClock.adjust("1 second");
			yield* estimateOnCards().toBeAbsent();

			yield* play.click(Locator.attr("title", "Switch view"));
			yield* play.click(HtmlLocator.role("menuitem", { name: "Save as view" }));
			yield* TestClock.adjust("1 second");
			yield* play.type(HtmlLocator.label("View name"), "Lean");
			yield* play.fire(HtmlLocator.label("View name"), "keydown", {
				key: "Enter",
			});
			yield* TestClock.adjust("1 second");
			yield* play
				.expect(HtmlLocator.role("button", { name: /Lean/ }))
				.toExist();

			// All forgets the hidden field; picking the view brings it back.
			yield* play.click(HtmlLocator.role("button", { name: /Lean/ }));
			yield* play.click(HtmlLocator.role("menuitem", { name: "All" }));
			yield* TestClock.adjust("1 second");
			yield* play.click(HtmlLocator.role("tab", { name: "Board" }));
			yield* TestClock.adjust("1 second");
			yield* estimateOnCards().toExist();
			yield* play.click(Locator.attr("title", "Switch view"));
			yield* play.click(HtmlLocator.role("menuitem", { name: "Lean" }));
			yield* TestClock.adjust("1 second");
			yield* estimateOnCards().toBeAbsent();
		}),
	);

	it.effect("+ New record opens the new record in the panel", () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(DatabaseInWorkspace, {
				workspaceId: "w1",
				pageId: "p1",
				databaseId: "db1",
			});
			yield* TestClock.adjust("1 second");
			yield* play.click(HtmlLocator.role("button", { name: "+ New record" }));
			yield* TestClock.adjust("1 second");
			yield* play
				.expect(HtmlLocator.role("dialog", { name: "Record details" }))
				.toExist();
			yield* play
				.expect(HtmlLocator.role("textbox", { name: "Record title" }))
				.toExist();
			yield* play.fire(
				HtmlLocator.role("dialog", { name: "Record details" }),
				"cancel",
			);
			yield* TestClock.adjust("1 second");
			yield* play.expect(HtmlLocator.role("dialog")).toBeAbsent();
		}),
	);
});
