import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * `migrations/` sits next to `src/` and `dist/`. Run from `src/db/` or `dist/db/`
 * it is two levels up; the Electron bundle is one file, `resources/dist/index.js`,
 * where it is one level up (`resources/migrations`, see scripts/bundle-server.sh).
 */
export const migrationsDir =
	[path.join(here, "../../migrations"), path.join(here, "../migrations")].find(
		(dir) => fs.existsSync(dir),
	) ?? path.join(here, "../../migrations");
