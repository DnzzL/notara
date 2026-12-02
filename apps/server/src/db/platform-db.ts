import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Context, Layer } from "effect";
import { migrationsDir } from "./migrations-dir.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const platformDbPath = process.env.DATA_DIR
	? path.join(process.env.DATA_DIR, "platform.db")
	: path.join(__dirname, "../../../../.data", "platform.db");

const platformMigrationsDir = path.join(migrationsDir, "platform");

// Ensure data directory exists before opening
const dataDir = path.dirname(platformDbPath);
if (!fs.existsSync(dataDir)) {
	fs.mkdirSync(dataDir, { recursive: true });
}

export class PlatformDb extends Context.Service<PlatformDb, Database>()(
	"PlatformDb",
) {}

/**
 * Applies SQL migrations from `dir` to `db`, tracking applied files in a
 * `_migrations` table. Idempotent: already-applied files are skipped.
 * On first use after upgrading from the old "catch already exists" approach,
 * existing migrations are recorded even if they throw "already exists".
 * Then reports/cleans orphan rows and turns foreign_keys ON for `db` (callers
 * that keep using this connection, like platform.db, get enforcement).
 */
export const applyMigrations = (db: Database, dir: string): void => {
	db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
	const applied = new Set<string>(
		(db.query("SELECT name FROM _migrations").all() as { name: string }[]).map(
			(r) => r.name,
		),
	);
	const files = fs
		.readdirSync(dir)
		.filter((f) => f.endsWith(".sql"))
		.sort();
	for (const file of files) {
		if (applied.has(file)) continue;
		const sql = fs.readFileSync(path.join(dir, file), "utf-8");
		try {
			db.exec(sql);
		} catch (e: any) {
			// Bootstrap: existing installs may have already applied this migration.
			// Record it in _migrations so future runs skip it cleanly.
			if (
				!e.message?.includes("already exists") &&
				!e.message?.includes("duplicate column")
			)
				throw e;
		}
		db.prepare(
			"INSERT OR IGNORE INTO _migrations (name, applied_at) VALUES (?, ?)",
		).run(file, new Date().toISOString());
	}
	checkForeignKeys(db);
	db.run("PRAGMA foreign_keys = ON");
};

type FkViolation = {
	table: string;
	rowid: number;
	parent: string;
	fkid: number;
};

/**
 * Orphans fixed by nulling the dangling column: lossless (no row deleted), the
 * row just loses a link it can live without. A page surfaces at the root; a
 * record keeps its title and values, as when purgePage unlinks its backing page.
 */
const NULLABLE_LINKS = new Set([
	"pages.parent_id -> pages",
	"database_records.page_id -> pages",
]);
const LOGGED_IDS_CAP = 20;

/**
 * Reports orphan rows (one count per foreign key), then repairs them if safe.
 * 1. NULLABLE_LINKS: the dangling column is set to NULL (logged as one JSON line).
 * 2. ON DELETE CASCADE FKs: the parent is gone, so turning FKs on would have
 *    deleted the row; delete it unless a surviving row still points at it.
 * Anything else (no-action FKs, a survivor referencing an orphan) rolls
 * everything back and throws: the operator decides, we never guess.
 * Must run with foreign_keys OFF (the default for a new connection).
 */
export const checkForeignKeys = (db: Database): void => {
	const check = () =>
		db.query("PRAGMA foreign_key_check").all() as FkViolation[];
	const fks = new Map<
		string,
		{ id: number; from: string; on_delete: string }[]
	>();
	const fkOf = (v: FkViolation) => {
		if (!fks.has(v.table))
			fks.set(
				v.table,
				db.query(`PRAGMA foreign_key_list("${v.table}")`).all() as any[],
			);
		return fks.get(v.table)!.find((r) => r.id === v.fkid)!;
	};
	const summary = (vs: FkViolation[]) => {
		const counts: Record<string, number> = {};
		for (const v of vs) {
			const k = `${v.table}.${fkOf(v).from} -> ${v.parent}`;
			counts[k] = (counts[k] ?? 0) + 1;
		}
		return JSON.stringify(counts);
	};
	const found = check();
	if (found.length === 0) return;
	console.log(`foreign key check: orphan rows ${summary(found)}`);
	const repaired: Record<string, { count: number; ids: string[] }> = {};
	db.transaction(() => {
		for (const v of found) {
			const k = `${v.table}.${fkOf(v).from} -> ${v.parent}`;
			if (!NULLABLE_LINKS.has(k)) continue;
			const r = repaired[k] ?? { count: 0, ids: [] };
			repaired[k] = r;
			r.count++;
			if (r.ids.length < LOGGED_IDS_CAP) {
				const row = db
					.query(`SELECT id FROM "${v.table}" WHERE rowid = ?`)
					.get(v.rowid) as { id: string };
				r.ids.push(row.id);
			}
			db.run(
				`UPDATE "${v.table}" SET "${fkOf(v).from}" = NULL WHERE rowid = ?`,
				[v.rowid],
			);
		}
		for (let vs = check(); vs.length; vs = check()) {
			const stuck = vs.filter((v) => fkOf(v).on_delete !== "CASCADE");
			if (stuck.length)
				throw new Error(
					`Cannot turn foreign keys on: orphan rows that are not safe to delete ${summary(stuck)}. Fix them by hand, then restart.`,
				);
			for (const v of vs)
				db.run(`DELETE FROM "${v.table}" WHERE rowid = ?`, [v.rowid]);
		}
	})();
	if (Object.keys(repaired).length)
		console.log(
			JSON.stringify({
				ts: new Date().toISOString(),
				level: "Warn",
				msg: "foreignKeyRepair",
				foreignKeyRepair: true,
				repaired,
			}),
		);
	console.log("foreign key check: orphan rows deleted");
};

/** Apply the platform-DB migrations to a given Database (used by tests). */
export const runPlatformMigrations = (db: Database): void => {
	applyMigrations(db, platformMigrationsDir);
};

/** Single shared Database instance for platform.db (users, workspaces, auth). */
export const platformDb = new Database(platformDbPath);
applyMigrations(platformDb, platformMigrationsDir);

export const PlatformDbLive = Layer.succeed(PlatformDb, platformDb);

/** For tests that need an isolated database at a custom path. */
export const makePlatformDbLayer = (
	dbPath: string = platformDbPath,
): Layer.Layer<PlatformDb> => {
	const dir = path.dirname(dbPath);
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	const db = new Database(dbPath);
	applyMigrations(db, platformMigrationsDir);
	return Layer.succeed(PlatformDb, db);
};
