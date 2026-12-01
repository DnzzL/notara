import { assert, describe, it } from "@effect/vitest";

// Every module but the entry point (main.ts boots the app) and the tests.
const modules = import.meta.glob(
	["./*.ts", "!./*.test.ts", "!./*.d.ts", "!./main.ts"],
	{
		eager: true,
	},
);

describe("Query and Command services", () => {
	// Two queries under one key share one cache entry: the Share modal's
	// role-less members list used to fill the settings Members tab.
	it("each key names one service", () => {
		const owners = new Map<string, Set<unknown>>();
		for (const exports of Object.values(modules))
			for (const value of Object.values(exports as object)) {
				const key = (value as { key?: unknown } | null)?.key;
				if (typeof value !== "function" || typeof key !== "string") continue;
				owners.set(key, (owners.get(key) ?? new Set()).add(value));
			}
		const shared = [...owners].filter(([, s]) => s.size > 1).map(([k]) => k);
		assert.isAbove(owners.size, 10);
		assert.deepStrictEqual(shared, []);
	});
});
