// Dev-only visual-diff loop. usage: node shoot.mjs [routeFilter]
// Run (repo root, 3 terminals, then the loop):
//   1. server:      PORT=3100 DATA_DIR=/tmp/vd BETTER_AUTH_SECRET=<any 32+ chars> bun run --cwd packages/server dev
//                   (build shared first; TRUSTED_ORIGINS must include http://localhost:5173, the seed's origin)
//   2. baseline:    bunx vite --config vite.dev.config.ts --port 5173 (cwd packages/app-effectui of a checkout of the baseline, e.g. a worktree at main)
//   3. candidate:   bunx vite --config vite.dev.config.ts --port 5190 (cwd packages/app-effectui of the change)
//   4. node tools/visual-diff/seed.mjs http://127.0.0.1:3100 && node tools/visual-diff/shoot.mjs
// Hover rows need a hover-capable pointer, which headless Chrome lacks (Tailwind wraps hover: in @media (hover: hover)):
//   AGENT_BROWSER_ARGS=--blink-settings=primaryHoverType=2 (set it before the session starts).
// Both sides are builds of app-effectui, so both take the `newPath` routes (the baseline is called "old" in file names, the candidate "new").
// Ports override: VD_OLD (baseline), VD_NEW (candidate) (default http://localhost:5173 / :5190); VD_SESSION names the browser.
// Shoots every route in both builds at desktop+mobile, diffs with pixelmatch,
// writes out/<route>.<vp>.{old,new,diff}.png and out/report.md.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

// VD_OUT: another output folder, trailing slash (with its own seed.json), e.g. to shoot a second build next to a running loop.
const out = process.env.VD_OUT ?? new URL("./out/", import.meta.url).pathname;
const seed = JSON.parse(readFileSync(`${out}seed.json`, "utf8"));
const OLD = process.env.VD_OLD ?? "http://localhost:5173";
const NEW = process.env.VD_NEW ?? "http://localhost:5190";
const VIEWPORTS = { desktop: [1440, 900], mobile: [390, 844] };
const ab = (...a) =>
	execFileSync("agent-browser", ["--session", process.env.VD_SESSION ?? "vd", ...a], { encoding: "utf8" });

// Same page in both apps: the old front's `?page=` route, app-effectui's `/w/:slug/p/:id`.
const on = (id) => ({ path: `/${seed.slug}?page=${id}`, newPath: `/w/${seed.slug}/p/${id}`, auth: true });
const settingsRows = () => {
	const at = (slug, extra) => ({ path: `/settings/${slug}`, auth: true, ...extra });
	const tab = (name, f = "true") => `tab('${name}', () => ${f})`;
	const focus = (sel) => `(document.querySelector('${sel}').focus(), true)`;
	return [
		{ name: "settings-notfound", ...at("nope") },
		{ name: "settings-quiet", ...at(seed.quietSlug) },
		{ name: "settings-member", ...at(seed.slug, { auth: "member" }) },
		{ name: "settings-email-focus", ...at(seed.slug, { act: focus("input[name=invite-email]") }) },
		{ name: "settings-email-filled", ...at(seed.slug, { act: focus("input[name=invite-email]"), steps: [["keyboard", "type", "colleague@example.com"]] }) },
		{ name: "settings-copy-hover", ...at(seed.slug, { act: "mark((e) => text(e) === 'Copy')", steps: [["hover", "[data-vd]"]] }) },
		// Headless Chrome denies the clipboard: the stub stands in for a granted permission, so "Copied!" shows.
		{ name: "settings-copied", ...at(seed.slug, { act: "(navigator.clipboard.writeText = async () => {}, click((e) => text(e) === 'Copy'))" }) },
		{ name: "settings-copy-denied", ...at(seed.slug, { act: "click((e) => text(e) === 'Copy')" }) },
		{ name: "settings-remove-hover", ...at(seed.slug, { steps: [["hover", "button[title=\"Remove member\"]"]] }) },
		{ name: "settings-revoke-hover", ...at(seed.slug, { act: tab("API keys", "mark((e) => text(e) === 'Revoke')"), steps: [["wait", "700"], ["hover", "[data-vd]"]] }) },
		{ name: "settings-tab-hover", ...at(seed.slug, { act: "mark((e) => text(e) === 'Backups', '[role=tab]')", steps: [["hover", "[data-vd]"]] }) },
		{ name: "settings-keys", ...at(seed.slug, { act: tab("API keys") }) },
		// API keys belong to the person, not the workspace: the member has none.
		{ name: "settings-keys-empty", ...at(seed.slug, { auth: "member", act: tab("API keys") }) },
		{ name: "settings-keys-form", ...at(seed.slug, { auth: "member", act: tab("API keys", focus('input[name="api-key-name"]')), steps: [["wait", "700"], ["keyboard", "type", "Deploy bot"]] }) },
		// The raw key is random: both shots differ by exactly those glyphs.
		{ name: "settings-keys-created", ...at(seed.slug, { auth: "member", cleanup: "Deploy bot", act: tab("API keys", focus('input[name="api-key-name"]')), steps: [["wait", "700"], ["keyboard", "type", "Deploy bot"], ["press", "Enter"], ["wait", "1200"]] }) },
		{ name: "settings-invite-submit", ...at(seed.quietSlug, { act: focus("input[name=invite-email]"), steps: [["keyboard", "type", "colleague@example.com"], ["press", "Enter"], ["wait", "1200"]] }) },
		{ name: "settings-tab-focus", ...at(seed.slug, { act: focus("[role=tab]") }) },
		{ name: "settings-backups", ...at(seed.slug, { act: tab("Backups") }) },
		{ name: "settings-backups-s3", ...at(seed.slug, { act: tab("Backups", "(document.querySelector('input[name=s3-enabled]').click(), true)") }) },
		{ name: "settings-backups-denied", ...at(seed.slug, { auth: "member", act: tab("Backups") }) },
		// The workspace menu is where Settings, Import and Trash open from.
		{ name: "settings-switcher", path: `/${seed.slug}`, newPath: `/w/${seed.slug}`, auth: true, act: "drawer(() => click((e) => e.title === 'Switch workspace'))" },
		{ name: "settings-import", path: `/${seed.slug}`, newPath: `/w/${seed.slug}`, auth: true, act: "drawer(() => click((e) => e.title === 'Switch workspace') && later(() => click((e) => text(e) === 'Import', '[role=menuitem], button')))" },
		// A file chosen (not a real archive, which also makes Import fail: the error state).
		{ name: "settings-import-file", path: `/${seed.slug}`, newPath: `/w/${seed.slug}`, auth: true, act: "drawer(() => click((e) => e.title === 'Switch workspace') && later(() => click((e) => text(e) === 'Import', '[role=menuitem], button')))", steps: [["wait", "1200"], ["upload", "input[name=import-file]", `${out}notion-export.zip`]] },
		{ name: "settings-import-error", path: `/${seed.slug}`, newPath: `/w/${seed.slug}`, auth: true, act: "drawer(() => click((e) => e.title === 'Switch workspace') && later(() => click((e) => text(e) === 'Import', '[role=menuitem], button')))", steps: [["wait", "1200"], ["upload", "input[name=import-file]", `${out}notion-export.zip`], ["wait", "300"], ["find", "role", "button", "click", "--name", "Import", "--exact"], ["wait", "1500"]] },
		{ name: "settings-about", ...at(seed.slug, { act: tab("About") }) },
	];
};
// Router devtools only exist in the old app's dev build.
const NO_DEVTOOLS = "document.querySelectorAll('.TanStackRouterDevtools, [class*=\"tsrd\"], [class*=\"TanStackRouter\"]').forEach((e) => e.remove()); [...document.querySelectorAll('button')].filter((b) => b.textContent.includes('TanStack Router')).forEach((b) => (b.parentElement?.tagName === 'BODY' ? b : b.parentElement).remove())";
// Database column rows (NO-31): the title column's menu, a column dragged by its grip, a page chip.
// Hide and drag change the database, so `restore` puts it back after each shot (both apps start alike).
const dbColumnRows = () => {
	const proj = (extra) => ({ ...on(seed.projPageId), vps: ["desktop"], ...extra });
	const th = "th[data-field-id=__title__]";
	const open = `press(document.querySelector('${th} > button, ${th} > div'))`;
	const item = (label) => `${open} && later(() => click((e) => text(e) === '${label}', 'div, button'))`;
	// Real pointer on the Summary column's grip (x 625, y 178 at 1440x900), two moves so dnd-kit's distance and the native drag both start.
	const grab = [["mouse", "move", "625", "178"], ["mouse", "down"], ["mouse", "move", "700", "180", "--steps", "8"], ["mouse", "move", "760", "180", "--steps", "8"]];
	return [
		{ name: "title-menu", ...proj({ act: open }) },
		{ name: "title-rename", ...proj({ act: item("Rename column"), steps: [["wait", "600"], ["eval", "var i = document.querySelector('input[name=field-rename]'); i.focus(); i.select(); true"], ["keyboard", "type", "Task"]] }) },
		{ name: "title-hide", ...proj({ act: item("Hide column"), restore: "title" }) },
		{ name: "col-drag", ...proj({ steps: grab, post: [["mouse", "up"]], restore: "order" }) },
		// Dropped, then reloaded: the new order is the server's.
		{ name: "col-reorder", ...proj({ steps: [...grab, ["mouse", "up"], ["wait", "800"], ["eval", "location.reload()"], ["wait", "2500"], ["eval", NO_DEVTOOLS]], restore: "order" }) },
		{ name: "chip-hover", ...proj({ act: "mark((e) => e.title.startsWith('Roadmap 2026'), 'span')", steps: [["hover", "[data-vd]"]] }) },
	];
};
const ROUTES = [
	{ name: "login", path: "/login", auth: false },
	{ name: "landing", path: "/", auth: false },
	{ name: "privacy", path: "/privacy", auth: false },
	{ name: "terms", path: "/terms", auth: false },
	{ name: "share", path: `/p/${seed.token}`, auth: false },
	// Public shares (NO-28): the server blanks page links, view references and people; a database is a plain table.
	{ name: "share-db", path: `/p/${seed.dbToken}`, auth: false },
	{ name: "share-props", path: `/p/${seed.projToken}`, auth: false },
	{ name: "share-viewref", path: `/p/${seed.viewRefToken}`, auth: false },
	{ name: "share-gallery", path: `/p/${seed.galleryToken}`, auth: false },
	{ name: "workspaces", path: "/workspaces", auth: true },
	{ name: "admin", path: "/admin", auth: true },
	{ name: "admin-workspaces", path: "/admin", auth: true, act: "click((e) => /^Workspaces \\(/.test(text(e)), 'button')" },
	{ name: "tree", path: `/${seed.slug}`, newPath: `/w/${seed.slug}`, auth: true },
	{ name: "page", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true },
	{ name: "settings", path: `/settings/${seed.slug}`, auth: true },
	// Settings (NO-26): every tab, the owner / member / empty-workspace variants, hover and focus.
	...settingsRows(),
	// Overlays: same page, then `act` (DOM script run in both apps, returns false if the trigger is missing).
	{ name: "page-menu", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "headerMore()" },
	{ name: "share-modal", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "headerMore() && later(() => click((e) => /^Share/.test(text(e)), '[role=menuitem], button'))" },
	{ name: "backlinks", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "click((e) => /backlink/.test(text(e)))" },
	{ name: "emoji", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "click((e) => text(e) === '🗺️')" },
	{ name: "templates", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "drawer(() => click((e) => /New page$/.test(text(e))))" },
	{ name: "search", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "drawer(() => click((e) => /^Search/.test(text(e))))" },
	{ name: "trash", path: `/${seed.slug}?page=${seed.pageId}`, newPath: `/w/${seed.slug}/p/${seed.pageId}`, auth: true, act: "drawer(() => click((e) => text(e).includes('Studio Notes')) && later(() => click((e) => text(e) === 'Trash', '[role=menuitem], button')))" },
	{ name: "db-table", path: `/${seed.slug}?page=${seed.dbPageId}`, newPath: `/w/${seed.slug}/p/${seed.dbPageId}`, auth: true },
	{ name: "db-board", path: `/${seed.slug}?page=${seed.dbPageId}`, newPath: `/w/${seed.slug}/p/${seed.dbPageId}`, auth: true, act: "click((e) => text(e) === 'Board', '[role=tab]')" },
	// Saved views (NO-19): the switcher, its « Save as view » input, the board's Fields menu.
	{ name: "view-switcher", ...on(seed.dbPageId), act: "board(() => click((e) => e.title === 'Switch view'))" },
	{ name: "save-as-view", ...on(seed.dbPageId), act: "board(() => click((e) => e.title === 'Switch view') && later(() => click((e) => text(e).endsWith('Save as view'))))" },
	{ name: "fields-menu", ...on(seed.dbPageId), act: "board(() => click((e) => text(e) === 'Fields'))" },
	// Boards and the field ruler on a phone (NO-29). Desktop is the column board / table, shot too.
	{ name: "board-grouped", ...on(seed.sprintPageId), act: "board(() => true)" },
	{ name: "board-group-tab", ...on(seed.sprintPageId), vps: ["mobile"], act: "board(() => click((e) => text(e).startsWith('Review'), '[role=tab]'))" },
	{ name: "board-nostage", ...on(seed.sprintPageId), vps: ["mobile"], act: "board(() => click((e) => text(e).startsWith('Doing'), '[role=tab]') && later(() => click((e) => text(e).startsWith('Untitled'), '[role=tab]')))" },
	{ name: "board-empty", ...on(seed.nothingPageId), act: "board(() => true)" },
	{ name: "ruler-field", ...on(seed.projPageId), vps: ["mobile"], act: "click((e) => text(e).endsWith('Budget'), '[aria-label=Field] [role=tab]')" },
	{ name: "ruler-edit", ...on(seed.projPageId), vps: ["mobile"], act: "click((e) => text(e).endsWith('Budget'), '[aria-label=Field] [role=tab]') && later(() => click(() => true, '.db-ruler-row .v'))" },
	{ name: "ruler-summary", ...on(seed.projPageId), vps: ["mobile"], act: "click((e) => text(e).endsWith('Budget'), '[aria-label=Field] [role=tab]') && later(() => { const s = document.querySelector('select[name=mobile-column-summary]'); s.value = 'sum'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })" },
	// Calendar (NO-27). Desktop is the month grid, mobile the agenda; `+` is invisible until a day is hovered, so it is pressed.
	{ name: "cal-month", ...on(seed.calPageId), act: "calendar(() => true)" },
	{ name: "cal-next", ...on(seed.calPageId), vps: ["desktop"], act: "calendar(() => click((e) => text(e) === '›'))" },
	{ name: "cal-field-shipped", ...on(seed.calPageId), act: "calendar(() => pickDate('Shipped'))" },
	{ name: "cal-field-focus", ...on(seed.calPageId), vps: ["desktop"], act: "calendar(() => (document.querySelector('select[name=calendar-date-field]').focus(), true))" },
	{ name: "cal-add-dialog", ...on(seed.calPageId), vps: ["desktop"], act: "calendar(() => click((e) => e.title === 'Add record' && e.closest('.group').textContent.trim().startsWith('14')))" },
	{ name: "cal-add-typed", ...on(seed.calPageId), vps: ["desktop"], act: "calendar(() => click((e) => e.title === 'Add record' && e.closest('.group').textContent.trim().startsWith('14')))", steps: [["wait", "500"], ["keyboard", "type", "Offsite"]] },
	{ name: "cal-record", ...on(seed.calPageId), act: "calendar(() => click((e) => text(e) === 'Kickoff' || text(e).startsWith('Kickoff'), 'button.truncate, .db-agenda-row') && later(() => document.activeElement?.blur()))" },
	{ name: "cal-empty", ...on(seed.emptyCalPageId), act: "calendar(() => true)" },
	{ name: "cal-nodate", ...on(seed.dbPageId), act: "calendar(() => true)" },
	// Editor and database surfaces. `steps` are agent-browser commands run after `act`; `reset` empties
	// the Scratch block first, so each app types into the same data. `vps` limits a desktop-only surface.
	{ name: "gallery", ...on(seed.galleryId) },
	{ name: "gallery-end", ...on(seed.galleryId), act: "scrollEnd()" },
	{ name: "slash-menu", ...on(seed.scratchId), reset: true, act: "caret()", steps: [["keyboard", "type", "/"]] },
	// NO-41: a window shorter than the menu, resized after it opened: it caps its height and scrolls.
	{ name: "slash-menu-short", ...on(seed.scratchId), vps: ["desktop"], reset: true, act: "caret()", steps: [["keyboard", "type", "/"], ["set", "viewport", "1440", "420"], ["wait", "600"]] },
	{ name: "page-ref-menu-short", ...on(seed.scratchId), vps: ["desktop"], reset: true, act: "caret()", steps: [["keyboard", "type", "@"], ["set", "viewport", "1440", "300"], ["wait", "600"]] },
	{ name: "page-ref-menu", ...on(seed.scratchId), reset: true, act: "caret()", steps: [["keyboard", "type", "@"]] },
	{ name: "block-menu", ...on(seed.galleryId), vps: ["desktop"], act: "press(document.querySelector('[data-block-type=heading2] [title^=\"Click for options\"]'))" },
	// Block context menu (NO-30). Right-click is a real `contextmenu` at the element's centre; the handle opens on mouseup (app) / click (port).
	{ name: "block-menu-first", ...on(seed.menuLabId), vps: ["desktop"], act: "press(document.querySelector('[data-block-type=paragraph] [title^=\"Click for options\"]'))" },
	{ name: "block-menu-last", ...on(seed.menuLabId), vps: ["desktop"], act: "press([...document.querySelectorAll('[data-block-type=paragraph] [title^=\"Click for options\"]')].at(-1))" },
	{ name: "block-menu-right", ...on(seed.galleryId), vps: ["desktop"], act: "rclick(document.querySelector('[data-block-type=heading2]'))" },
	// NO-41: the menu stays inside the frame at every edge, both viewports. The old front clips at the bottom (NOT-237): these rows differ on purpose.
	{ name: "block-menu-right-edge", ...on(seed.galleryId), act: "rclick(document.querySelector('[data-block-type=heading2]'), innerWidth - 20, innerHeight - 20)" },
	{ name: "block-menu-bottom-edge", ...on(seed.galleryId), act: "rclick(document.querySelector('[data-block-type=heading2]'), innerWidth / 2, innerHeight - 20)" },
	{ name: "block-menu-right-mid", ...on(seed.galleryId), act: "rclick(document.querySelector('[data-block-type=heading2]'), innerWidth - 20, innerHeight / 2)" },
	{ name: "block-menu-left-edge", ...on(seed.galleryId), act: "rclick(document.querySelector('[data-block-type=heading2]'), 4, innerHeight - 20)" },
	{ name: "block-menu-hover", ...on(seed.galleryId), vps: ["desktop"], act: "press(document.querySelector('[data-block-type=heading2] [title^=\"Click for options\"]')) && later(() => mark((e) => text(e).includes('Move up'), '[role=menuitem]'))", steps: [["wait", "600"], ["hover", "[data-vd]"]] },
	{ name: "dbmenu-handle", ...on(seed.menuLabId), vps: ["desktop"], act: "press(document.querySelector('[data-block-type=database] [title^=\"Click for options\"]'))" },
	{ name: "dbmenu-hover", ...on(seed.menuLabId), vps: ["desktop"], act: "press(document.querySelector('[data-block-type=database] [title^=\"Click for options\"]')) && later(() => mark((e) => text(e).includes('Delete database'), '[role=menuitem]'))", steps: [["wait", "600"], ["hover", "[data-vd]"]] },
	{ name: "dbmenu-name", ...on(seed.menuLabId), vps: ["desktop"], act: "rclick(document.querySelector('[data-block-type=database] .db-toolbar-name'))" },
	// A right-click inside the table must not open anything (shouldOpenBlockMenu).
	{ name: "dbmenu-body", ...on(seed.menuLabId), vps: ["desktop"], act: "rclick(document.querySelector('[data-block-type=database] .db-toolbar-name').parentElement, 40, 10) || true" },
	{ name: "dbmenu-loose", ...on(seed.looseLabId), vps: ["desktop"], act: "press(document.querySelector('[data-block-type=database] [title^=\"Click for options\"]'))" },
	{ name: "page-loose-db", ...on(seed.looseLabId) },
	{ name: "page-menu-lab", ...on(seed.menuLabId) },
	{ name: "view-ref", ...on(seed.viewRefId) },
	{ name: "db-props", ...on(seed.projPageId) },
	{ name: "add-property", ...on(seed.projPageId), vps: ["desktop"], act: "press([...document.querySelectorAll('thead th button')].find((b) => text(b) === '+'))" },
	{ name: "column-menu", ...on(seed.projPageId), vps: ["desktop"], act: "press([...document.querySelectorAll('thead th')].find((t) => t.textContent.includes('Budget')).querySelector('[data-col-menu-trigger], [aria-haspopup=menu]'))" },
	// NO-41: pickers and the column menu in a window shorter than the page, resized after opening.
	{ name: "select-picker-short", ...on(seed.projPageId), vps: ["desktop"], act: "edit(5)", steps: [["set", "viewport", "1440", "300"], ["wait", "600"]] },
	{ name: "relation-picker-short", ...on(seed.projPageId), vps: ["desktop"], act: "edit(9)", steps: [["set", "viewport", "1440", "300"], ["wait", "600"]] },
	{ name: "column-menu-short", ...on(seed.projPageId), vps: ["desktop"], act: "press([...document.querySelectorAll('thead th')].find((t) => t.textContent.includes('Budget')).querySelector('[data-col-menu-trigger], [aria-haspopup=menu]'))", steps: [["set", "viewport", "1440", "300"], ["wait", "600"]] },
	{ name: "select-picker", ...on(seed.projPageId), vps: ["desktop"], act: "edit(5)" },
	{ name: "relation-picker", ...on(seed.projPageId), vps: ["desktop"], act: "edit(9)" },
	// A dispatched click counts as no pointer, so Chrome rings the focused sheet (:focus-visible); a
	// real click doesn't. Blurring gives what a mouse user sees.
	{ name: "record-panel", ...on(seed.projPageId), act: "press(document.querySelector('button[title=\"Open record\"], .db-ruler-row .n')) && later(() => document.activeElement?.blur())" },
	...dbColumnRows(),
];
// Helpers for `act`, defined in the page before it runs. later() lets a menu render before the next click.
const HELPERS = `
var text = (e) => e.textContent.trim();
var click = (pred, sel = 'button') => { const e = [...document.querySelectorAll(sel)].find(pred); e?.click(); return !!e; };
var later = (f) => (setTimeout(f, 300), true);
// Tags the element a following hover step targets (an attribute both apps leave alone).
var mark = (pred, sel = 'button') => { const e = [...document.querySelectorAll(sel)].find(pred); e?.setAttribute('data-vd', ''); return !!e; };
var tab = (name, f) => click((e) => text(e) === name, '[role=tab]') && later(f);
var calendar = (f) => click((e) => text(e) === 'Calendar', '[role=tab]') && later(f);
// The date-field picker: a <select> on desktop, a strip of tabs on a phone.
var pickDate = (name) => { const s = document.querySelector('select[name=calendar-date-field]'); if (s && s.offsetParent) { s.value = [...s.options].find((o) => o.text === name).value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; } return click((e) => text(e).endsWith(name), '[aria-label="Date field"] [role=tab]'); };
var board = (f) => click((e) => text(e) === 'Board', '[role=tab]') && later(f);
// Sidebar actions on a phone go through the drawer, as a user would.
var drawer = (f) => { const t = document.querySelector('[aria-label="Toggle sidebar"]'); if (innerWidth >= 880 || !t) return f(); t.click(); return later(f); };
// Real pointer sequence: the old front opens menus on mouseup (dnd-kit handles), the port on click.
var press = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0 }; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, o)); return true; };
// A right-click at the element's centre (or at x,y): the event the browser sends before its own menu.
var rclick = (el, x, y) => { if (!el) return false; const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x ?? r.x + r.width / 2, clientY: y ?? r.y + r.height / 2, button: 2 })); return true; };
var cell = (i) => document.querySelectorAll('table tbody tr:first-child td')[i]?.querySelector('div');
// Caret at the end of the page's first editor paragraph, as a click there would leave it.
var caret = () => { const p = document.querySelector('[contenteditable=true] p'); if (!p) return false; p.closest('[contenteditable]').focus(); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); return true; };
// The old front selects a cell on the first click and edits on the second; the port edits on the first.
// A user clicks a cell they can see: bring it into view first, as far as the app would.
var edit = (i) => (cell(i)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), press(cell(i))) && later(() => document.activeElement?.tagName === 'INPUT' || press(cell(i)));
var scrollEnd = () => { const s = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.clientHeight - a.clientHeight)[0]; (s ?? document.scrollingElement).scrollTop = 1e6; return true; };
var headerMore = () => { const bs = [...document.querySelectorAll('button')]; const i = bs.findIndex((b) => text(b) === '☆'); const b = bs.slice(i + 1).find((x) => text(x) === '⋯'); b?.click(); return i >= 0 && !!b; };
`;
const only = process.argv[2];

const setAuth = (on) => {
	ab("cookies", "clear");
	if (!on) return;
	for (const c of on === "member" ? seed.memberCookies : seed.cookies) {
		const i = c.indexOf("=");
		// A production server (NODE_ENV=production) names it `__Secure-…`, which Chrome only takes with Secure.
		ab("cookies", "set", c.slice(0, i), c.slice(i + 1), "--url", OLD, ...(c.startsWith("__Secure-") ? ["--secure"] : []));
	}
};
// Leave the page first: an editor saves what was typed when it unloads.
const resetScratch = async () => {
	ab("open", "about:blank");
	ab("wait", "1500");
	const res = await fetch(`${seed.server}/api`, {
		method: "POST",
		headers: { "content-type": "application/json", cookie: seed.cookies.join("; "), "x-workspace-id": seed.wsId },
		body: JSON.stringify({ _tag: "Request", id: "1", tag: "updateBlock", payload: { id: seed.scratchBlockId, content: "<p></p>" }, headers: [] }),
	});
	if (!(await res.text()).includes("Success")) throw new Error("reset of the Scratch block failed");
};
// A row that creates a key: revoke it after each shot, so both apps start from the same list.
const revokeKeys = async (name) => {
	const call = async (id, tag, payload) =>
		(await fetch(`${seed.server}/api`, {
			method: "POST",
			headers: { "content-type": "application/json", connection: "close", cookie: seed.memberCookies.join("; "), "x-workspace-id": seed.wsId },
			body: JSON.stringify({ _tag: "Request", id, tag, payload, headers: [] }),
		})).json();
	const out = await call("1", "listApiKeys", null);
	const keys = out.find((r) => r._tag === "Exit")?.exit.value ?? [];
	for (const k of keys.filter((k) => k.name === name)) await call("2", "revokeApiKey", { id: k.id });
};
// The owner's RPC, for putting a database back after a row changed it.
const owner = async (tag, payload) => {
	const res = await fetch(`${seed.server}/api`, {
		method: "POST",
		headers: { "content-type": "application/json", connection: "close", cookie: seed.cookies.join("; "), "x-workspace-id": seed.wsId },
		body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
	});
	return (await res.json()).find((r) => r._tag === "Exit").exit.value;
};
const restoreDb = async (what) => {
	const [db] = await owner("listDatabases", { pageId: seed.projPageId });
	if (what === "title") await owner("updateDatabase", { id: db.id, titleHidden: false, titleLabel: "Name" });
	// Fields were created in order and ids are ULIDs: sorted, they are the seeded order.
	if (what === "order") await owner("reorderFields", { databaseId: db.id, fieldIds: (await owner("listFields", { databaseId: db.id })).map((f) => f.id).sort() });
};
const shoot = async (origin, route, vp, file, path = route.path) => {
	if (route.reset) await resetScratch();
	ab("set", "viewport", String(VIEWPORTS[vp][0]), String(VIEWPORTS[vp][1]));
	ab("open", `${origin}${path}`);
	// Recent pages etc. live in localStorage per origin: start both apps from the same state.
	ab("eval", "localStorage.clear(); localStorage.setItem('notara_consent','rejected')");
	ab("open", `${origin}${path}`);
	ab("wait", "1800");
	// Router devtools only exist in the old app's dev build.
	ab("eval", NO_DEVTOOLS);
	// Autoplaying video is the one non-deterministic pixel source: freeze it on frame 0.
	ab("eval", "document.querySelectorAll('video').forEach((v) => { v.pause(); v.currentTime = 0; })");
	if (route.act && !ab("eval", `${HELPERS}(${route.act})`).includes("true"))
		console.warn(`act failed: ${route.name} ${vp} ${origin}`);
	for (const step of route.steps ?? []) ab(...step);
	ab("wait", route.act || route.steps ? "900" : "400");
	ab("screenshot", file);
	for (const step of route.post ?? []) ab(...step);
	if (route.cleanup) await revokeKeys(route.cleanup);
	if (route.restore) await restoreDb(route.restore);
	// Popovers sit on CSS anchor positioning: compare where the open one is, not only its pixels.
	if (route.act || route.steps)
		// The old front's menus don't all carry a role: take the last floating box with a shadow.
		return ab("eval", "var p = [...document.querySelectorAll('body *')].filter((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return /fixed|absolute/.test(c.position) && c.boxShadow !== 'none' && r.width * r.height > 5000 && r.width * r.height < innerWidth * innerHeight * 0.6 && !e.closest('.consent-banner'); }).at(-1); p ? (({ x, y, width, height }) => [x, y, width, height].map(Math.round).join(','))(p.getBoundingClientRect()) : '-'").trim().replaceAll('"', "");
	return "";
};

const rows = [];
for (const auth of [false, true, "member"]) {
	setAuth(auth);
	for (const route of ROUTES.filter((r) => r.auth === auth && (!only || r.name === only))) {
		for (const vp of route.vps ?? Object.keys(VIEWPORTS)) {
			const base = `${out}${route.name}.${vp}`;
			const popOld = await shoot(OLD, route, vp, `${base}.old.png`, route.newPath ?? route.path);
			const popNew = await shoot(NEW, route, vp, `${base}.new.png`, route.newPath ?? route.path);
			const pop = popOld || popNew ? `${popOld} / ${popNew}` : "";
			const a = PNG.sync.read(readFileSync(`${base}.old.png`));
			const b = PNG.sync.read(readFileSync(`${base}.new.png`));
			if (a.width !== b.width || a.height !== b.height) {
				rows.push({ route: route.name, vp, ratio: NaN, note: `size ${a.width}x${a.height} vs ${b.width}x${b.height}` });
				continue;
			}
			const diff = new PNG({ width: a.width, height: a.height });
			const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
			writeFileSync(`${base}.diff.png`, PNG.sync.write(diff));
			// "ink": diff over pixels that are not page background in either shot —
			// full-frame % flatters sparse pages (a blank "Not found" scores ~1%).
			let ink = 0;
			for (let i = 0; i < a.data.length; i += 4) {
				const bg = (d) => d[i] === 0xfa && d[i + 1] === 0xfa && d[i + 2] === 0xf8;
				if (!bg(a.data) || !bg(b.data)) ink++;
			}
			rows.push({ route: route.name, vp, ratio: n / (a.width * a.height), ink: n / Math.max(ink, 1), pop });
		}
	}
}
ab("close");
const table = ["| route | viewport | frame diff % | ink diff % | popover x,y,w,h old / new |", "|---|---|---|---|---|", ...rows.map((r) => `| ${r.route} | ${r.vp} | ${Number.isNaN(r.ratio) ? r.note + " | " : `${(r.ratio * 100).toFixed(2)} | ${(r.ink * 100).toFixed(1)}`} | ${r.pop ?? ""} |`)].join("\n");
writeFileSync(`${out}report.md`, `${table}\n`);
console.log(table);
