// Dev-only: seed a deterministic account/workspace/pages on a running server.
// usage: node seed.mjs <serverUrl>   → writes out/seed.json (cookie + ids)
import { mkdirSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:3100";
const email = `vd-${Date.now().toString(36)}@example.com`;
const password = "TestPassword123!";
let cookie = "";
const jar = (res) => {
	for (const c of res.headers.getSetCookie()) cookie += `${c.split(";")[0]}; `;
};

const signUp = await fetch(`${base}/api/auth/sign-up/email`, {
	method: "POST",
	headers: { "content-type": "application/json", origin: "http://localhost:5173" },
	body: JSON.stringify({ email, password, name: "Visual Diff" }),
});
if (!signUp.ok) throw new Error(`sign-up ${signUp.status} ${await signUp.text()}`);
jar(signUp);

let seq = 1;
const rpc = async (tag, payload = null, ws) => {
	const id = String(seq++);
	const res = await fetch(`${base}/api`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			cookie,
			...(ws ? { "x-workspace-id": ws } : {}),
		},
		body: JSON.stringify({ _tag: "Request", id, tag, payload, headers: [] }),
	});
	const out = await res.json();
	const exit = out.find((r) => r.requestId === id && r._tag === "Exit");
	if (!exit || exit.exit._tag !== "Success")
		throw new Error(`${tag}: ${JSON.stringify(out)}`);
	return exit.exit.value;
};

const ws = await rpc("createWorkspace", { name: "Studio Notes", slug: `studio-${Date.now().toString(36)}` });
const page = (title, parentId = null) => rpc("createPage", { title, parentId }, ws.id);
const block = (pageId, type, content, index, parentId = null) =>
	rpc("createBlock", { pageId, type, content, index, parentId }, ws.id);

const roadmap = await page("Roadmap 2026");
const blocks = [
	["heading1", "<h1>Roadmap 2026</h1>"],
	["paragraph", "<p>Three themes for the year: <strong>speed</strong>, <em>focus</em> and <code>offline</code>.</p>"],
	["heading2", "<h2>Q1 — Foundations</h2>"],
	// One list item per block, as the editor itself stores them.
	["bulletList", "<ul><li><p>Ship the editor rewrite</p></li></ul>"],
	["bulletList", "<ul><li><p>Cut cold start in half</p></li></ul>"],
	["todo", '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Draft the plan</p></li></ul>'],
	["todo", '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Review with the team</p></li></ul>'],
	["blockquote", "<blockquote><p>Make it work, make it right, make it fast.</p></blockquote>"],
	["divider", "<hr>"],
	["paragraph", "<p>Closing notes go here.</p>"],
];
for (const [i, [type, content]] of blocks.entries()) await block(roadmap.id, type, content, i);
const child = await page("Q1 planning", roadmap.id);
await block(child.id, "paragraph", "<p>Child page body.</p>", 0);
const empty = await page("Meeting notes");
await updateIcon(roadmap.id, "🗺️");
async function updateIcon(id, icon) {
	await rpc("updatePage", { id, icon }, ws.id);
}
const token = await rpc("setPageSharing", { pageId: roadmap.id, enabled: true }, ws.id);
// One backlink into the roadmap, one trashed page, one database with a table and a board view.
await block(child.id, "paragraph", `<p>See <span data-page-ref="${roadmap.id}" class="page-reference">Roadmap 2026</span></p>`, 1);
await rpc("deletePage", { id: (await page("Old draft")).id }, ws.id);
const dbPage = await page("Tasks");
const db = await rpc("createDatabase", { pageId: dbPage.id, name: "Tasks" }, ws.id);
await block(dbPage.id, "database", db.id, 0);
const status = await rpc("createField", { databaseId: db.id, name: "Status", type: "select", options: ["Todo", "Doing", "Done"], relationTargetDbId: null }, ws.id);
for (const [title, s] of [["Write spec", "Done"], ["Build editor", "Doing"], ["Ship beta", "Todo"]]) {
	const rec = await rpc("createRecord", { databaseId: db.id, title }, ws.id);
	await rpc("updateFieldValue", { recordId: rec.id, fieldId: status.id, value: s }, ws.id);
}
const views = await rpc("listViews", { databaseId: db.id }, ws.id);
if (!views.some((v) => v.type === "table"))
	await rpc("createView", { databaseId: db.id, name: "Table", type: "table", groupByFieldId: null }, ws.id);
const board = await rpc("createView", { databaseId: db.id, name: "Board", type: "board", groupByFieldId: status.id }, ws.id);

// One field of every type on a second database ("Projects"), related to Tasks.
const me = await (await fetch(`${base}/api/auth/get-session`, { headers: { cookie } })).json();
const projPage = await page("Projects");
const proj = await rpc("createDatabase", { pageId: projPage.id, name: "Projects" }, ws.id);
await block(projPage.id, "database", proj.id, 0);
const field = (name, type, extra = {}) =>
	rpc("createField", { databaseId: proj.id, name, type, options: null, relationTargetDbId: null, ...extra }, ws.id);
const fNotes = await field("Summary", "text");
const fBudget = await field("Budget", "number");
const fPhase = await field("Phase", "select", { options: ["Plan", "Build", "Ship"] });
const fTags = await field("Tags", "multiSelect", { options: ["web", "mobile", "infra"] });
const fDue = await field("Due", "date");
const fDone = await field("Done", "checkbox");
const fTasks = await field("Tasks", "relation", { relationTargetDbId: db.id });
await field("Double", "formula", { formula: "prop(\"Budget\") * 2" });
const fOwner = await field("Owner", "people");
const fDoc = await field("Doc", "page");
const tasks = await rpc("listRecords", { databaseId: db.id }, ws.id);
for (const [i, [title, notes, budget, phase, tags, due, done]] of [
	["Website", "Marketing site", "1200", "Build", '["web"]', "2026-03-02", "true"],
	["Mobile app", "iOS first", "5400", "Plan", '["mobile","web"]', "2026-06-15", "false"],
].entries()) {
	const r = await rpc("createRecord", { databaseId: proj.id, title }, ws.id);
	const set = (f, value) => rpc("updateFieldValue", { recordId: r.id, fieldId: f.id, value }, ws.id);
	await set(fNotes, notes); await set(fBudget, budget); await set(fPhase, phase); await set(fTags, tags);
	await set(fDue, due); await set(fDone, done); await set(fTasks, JSON.stringify([tasks[i].id]));
	await set(fOwner, JSON.stringify([me.user.id]));
	await set(fDoc, JSON.stringify([roadmap.id]));
}

// Calendar: a database with two date fields and records spread over the current month (one with an
// ISO timestamp, three on the same day, one with a long title, one undated), a saved calendar view,
// and an empty one. Dates follow the seeding day, so both apps draw the same month.
const calPage = await page("Schedule");
const cal = await rpc("createDatabase", { pageId: calPage.id, name: "Schedule" }, ws.id);
await block(calPage.id, "database", cal.id, 0);
const calField = (name, type) =>
	rpc("createField", { databaseId: cal.id, name, type, options: null, relationTargetDbId: null }, ws.id);
const cDue = await calField("Due", "date");
const cShipped = await calField("Shipped", "date");
const cOwner = await calField("Owner", "text");
const dayOf = (n) => {
	const d = new Date();
	d.setDate(n);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
for (const [title, due, shipped, owner] of [
	["Kickoff", dayOf(2), null, "Ada"],
	["Design review", dayOf(5), dayOf(8), "Grace"],
	["Write the launch announcement for the quarterly newsletter", dayOf(9), null, "Linus"],
	["Standup", dayOf(14), null, "Ada"],
	["Retro", dayOf(14), null, null],
	["Planning", dayOf(14), dayOf(20), "Grace"],
	["Demo", `${dayOf(18)}T09:30:00.000Z`, null, "Linus"],
	["Release", dayOf(25), dayOf(27), "Ada"],
	["Party", dayOf(28), null, null],
	["Someday maybe", null, null, "Grace"],
]) {
	const r = await rpc("createRecord", { databaseId: cal.id, title }, ws.id);
	for (const [f, value] of [[cDue, due], [cShipped, shipped], [cOwner, owner]])
		if (value) await rpc("updateFieldValue", { recordId: r.id, fieldId: f.id, value }, ws.id);
}
await rpc("createView", { databaseId: cal.id, name: "Calendar", type: "calendar", groupByFieldId: null }, ws.id);
const emptyCalPage = await page("Empty schedule");
const emptyCal = await rpc("createDatabase", { pageId: emptyCalPage.id, name: "Empty schedule" }, ws.id);
await block(emptyCalPage.id, "database", emptyCal.id, 0);
await rpc("createField", { databaseId: emptyCal.id, name: "When", type: "date", options: null, relationTargetDbId: null }, ws.id);

// Boards (NO-29): « Sprint » has four stages, cards with several properties (one with none, one long title,
// one outside every stage); « Nothing yet » is a board with a stage field and no card.
const sprintPage = await page("Sprint");
const sprint = await rpc("createDatabase", { pageId: sprintPage.id, name: "Sprint" }, ws.id);
await block(sprintPage.id, "database", sprint.id, 0);
const sField = (name, type, extra = {}) =>
	rpc("createField", { databaseId: sprint.id, name, type, options: null, relationTargetDbId: null, ...extra }, ws.id);
const sStage = await sField("Stage", "select", { options: ["Backlog", "Doing", "Review", "Shipped"] });
const sPriority = await sField("Priority", "select", { options: ["Low", "High"] });
const sPoints = await sField("Points", "number");
const sOwner = await sField("Owner", "text");
const sDue = await sField("Due", "date");
const sDone = await sField("Done", "checkbox");
for (const [title, stage, priority, points, owner, due, done] of [
	["Rewrite the importer", "Backlog", "High", "8", "Ada", null, null],
	["Fix flaky test", "Backlog", "Low", "1", null, null, null],
	["Board on phones", "Doing", "High", "5", "Grace", dayOf(12), null],
	["Write the launch announcement for the quarterly newsletter", "Review", "Low", "3", "Linus", dayOf(20), "true"],
	["Cut the release", "Shipped", null, null, "Ada", dayOf(3), "true"],
	["No stage yet", null, "Low", null, null, null, null],
	["Bare card", "Doing", null, null, null, null, null],
]) {
	const r = await rpc("createRecord", { databaseId: sprint.id, title }, ws.id);
	for (const [f, value] of [[sStage, stage], [sPriority, priority], [sPoints, points], [sOwner, owner], [sDue, due], [sDone, done]])
		if (value) await rpc("updateFieldValue", { recordId: r.id, fieldId: f.id, value }, ws.id);
}
await rpc("createView", { databaseId: sprint.id, name: "Board", type: "board", groupByFieldId: sStage.id }, ws.id);
const nothingPage = await page("Nothing yet");
const nothing = await rpc("createDatabase", { pageId: nothingPage.id, name: "Nothing yet" }, ws.id);
await block(nothingPage.id, "database", nothing.id, 0);
const nStage = await rpc("createField", { databaseId: nothing.id, name: "Stage", type: "select", options: ["Todo", "Done"], relationTargetDbId: null }, ws.id);
await rpc("createView", { databaseId: nothing.id, name: "Board", type: "board", groupByFieldId: nStage.id }, ws.id);

// An empty paragraph to type the slash and @ menus into (the slash menu only opens on an empty block).
const scratch = await page("Scratch");
const scratchBlock = await block(scratch.id, "paragraph", "<p></p>", 0);

// A view reference on its own page, so its row is not mixed with the other blocks.
const viewRef = await page("Board reference");
await block(viewRef.id, "viewReference", JSON.stringify({ databaseId: db.id, viewId: board.id }), 0);

// Every block type, nested blocks, a page link, a people block and a view reference.
const gallery = await page("Block gallery");
const g = [
	["heading1", "<h1>Heading one</h1>"],
	["heading2", "<h2>Heading two</h2>"],
	["heading3", "<h3>Heading three</h3>"],
	["paragraph", `<p>Plain text with a <span data-page-ref="${roadmap.id}" class="page-reference">Roadmap 2026</span> reference.</p>`],
	["blockquote", "<blockquote><p>A quote.</p></blockquote>"],
	["code", "<pre><code>const x = 1;</code></pre>"],
	["numberedList", "<ol><li><p>First</p></li></ol>"],
	["numberedList", "<ol><li><p>Second</p></li></ol>"],
	["callout", '<div data-callout><div class="callout-text">A callout.</div></div>'],
	["toggle", '<details open=""><summary>Toggle</summary><div data-details-content=""><p>Inside the toggle.</p></div></details>'],
	["pageLink", child.id],
	["people", JSON.stringify([me.user.id])],
	["divider", "<hr>"],
];
for (const [i, [type, content]] of g.entries()) await block(gallery.id, type, content, i);
const parent = await block(gallery.id, "bulletList", "<ul><li><p>Parent item</p></li></ul>", g.length);
// `index` is the page's depth-first order, children right after their parent.
const kid = await block(gallery.id, "bulletList", "<ul><li><p>Child item</p></li></ul>", g.length + 1, parent.id);
await block(gallery.id, "paragraph", "<p>Grandchild paragraph</p>", g.length + 2, kid.id);

// Block context menu (NO-30): a database between two paragraphs, and a page whose database no block points at.
const menuLab = await page("Menu lab");
await block(menuLab.id, "paragraph", "<p>Before the database.</p>", 0);
const labDb = await rpc("createDatabase", { pageId: menuLab.id, name: "Backlog" }, ws.id);
await block(menuLab.id, "database", labDb.id, 1);
await rpc("createRecord", { databaseId: labDb.id, title: "Write the docs" }, ws.id);
await block(menuLab.id, "paragraph", "<p>After the database.</p>", 2);
const looseLab = await page("Loose database");
await block(looseLab.id, "paragraph", "<p>The database below has no block.</p>", 0);
const looseDb = await rpc("createDatabase", { pageId: looseLab.id, name: "Loose" }, ws.id);
await rpc("createRecord", { databaseId: looseDb.id, title: "Unblocked" }, ws.id);

// Settings states: a second member (their cookies shoot the non-owner view), two API keys, and an
// empty second workspace (no keys, no other member).
const ownerCookie = cookie;
const quiet = await rpc("createWorkspace", { name: "Quiet Corner", slug: `quiet-${Date.now().toString(36)}` });
const memberSignUp = await fetch(`${base}/api/auth/sign-up/email`, {
	method: "POST",
	headers: { "content-type": "application/json", origin: "http://localhost:5173" },
	body: JSON.stringify({ email: email.replace("vd-", "vd-member-"), password, name: "Casey Member" }),
});
if (!memberSignUp.ok) throw new Error(`member sign-up ${memberSignUp.status}`);
cookie = "";
jar(memberSignUp);
const memberCookie = cookie;
await rpc("joinWorkspaceByToken", { inviteToken: ws.inviteToken });
cookie = ownerCookie;
await rpc("createApiKey", { name: "CI pipeline", scope: "read" }, ws.id);
await rpc("createApiKey", { name: "Docs sync", scope: "write", rootPageId: roadmap.id }, ws.id);

// Public shares (NO-28): a database, one of every field type, a view reference and the block gallery
// (page link, people), each shared on its own so a row shows one surface.
const shareToken = (pageId) => rpc("setPageSharing", { pageId, enabled: true }, ws.id);
const shares = {
	dbToken: await shareToken(dbPage.id),
	projToken: await shareToken(projPage.id),
	viewRefToken: await shareToken(viewRef.id),
	galleryToken: await shareToken(gallery.id),
};

const [sessionPair] = cookie.split("; ").filter(Boolean);
const out = process.env.VD_OUT ?? new URL("./out/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
// Fixture for the import rows: not a zip, so the import fails the same way in both apps.
writeFileSync(`${out}notion-export.zip`, "PK-not-a-zip");
writeFileSync(
	`${out}seed.json`,
	JSON.stringify({ email, password, slug: ws.slug, wsId: ws.id, ...shares, pageId: roadmap.id, childId: child.id, emptyId: empty.id, dbPageId: dbPage.id, projPageId: projPage.id, calPageId: calPage.id, sprintPageId: sprintPage.id, nothingPageId: nothingPage.id, emptyCalPageId: emptyCalPage.id, galleryId: gallery.id, menuLabId: menuLab.id, looseLabId: looseLab.id, viewRefId: viewRef.id, scratchId: scratch.id, scratchBlockId: scratchBlock.id, server: base, token, quietSlug: quiet.slug, memberCookies: memberCookie.split("; ").filter(Boolean), cookies: cookie.split("; ").filter(Boolean) }, null, 2),
);
console.log("seeded", ws.slug, roadmap.id, token);
