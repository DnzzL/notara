import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveMigrationsDir } from "../src/db/migrations-dir.js";

const roots: string[] = [];
const layout = (...dirs: string[]) => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "migrations-dir-"));
	roots.push(root);
	for (const d of dirs) fs.mkdirSync(path.join(root, d), { recursive: true });
	return root;
};
afterEach(() => {
	for (const r of roots.splice(0))
		fs.rmSync(r, { recursive: true, force: true });
});

describe("resolveMigrationsDir", () => {
	for (const [name, here] of [
		["src/db", "apps/server/src/db"],
		["dist/db", "apps/server/dist/db"],
	] as const) {
		test(`${name}: migrations/ is two levels up`, () => {
			const root = layout(here, "apps/server/migrations");
			expect(resolveMigrationsDir(path.join(root, here))).toBe(
				path.join(root, "apps/server/migrations"),
			);
		});
	}

	test("Electron bundle: resources/dist finds resources/migrations", () => {
		const root = layout("resources/dist", "resources/migrations");
		expect(resolveMigrationsDir(path.join(root, "resources/dist"))).toBe(
			path.join(root, "resources/migrations"),
		);
	});

	test("fails loudly when no layout matches", () => {
		const root = layout("somewhere/else");
		expect(() =>
			resolveMigrationsDir(path.join(root, "somewhere/else")),
		).toThrow(/migrations\/ not found/);
	});
});
