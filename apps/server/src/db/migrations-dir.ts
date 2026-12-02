import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `migrations/` sits next to `src/` and `dist/`. Run from `src/db/` or `dist/db/`
 * it is two levels up; the Electron bundle is one file, `resources/dist/index.js`,
 * where it is one level up (`resources/migrations`, see scripts/bundle-server.sh).
 */
export const resolveMigrationsDir = (here: string): string => {
	const candidates = [
		path.join(here, "../../migrations"),
		path.join(here, "../migrations"),
	];
	const found = candidates.find((dir) => fs.existsSync(dir));
	if (!found)
		throw new Error(
			`migrations/ not found, looked in ${candidates.join(", ")}`,
		);
	return found;
};

export const migrationsDir = resolveMigrationsDir(
	path.dirname(fileURLToPath(import.meta.url)),
);
