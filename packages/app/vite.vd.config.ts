// Dev-only: packages/app's vite config with the API proxy pointed at NOTARA_SERVER.
import * as mod from "./vite.config.ts";

const target = process.env.NOTARA_SERVER ?? "http://127.0.0.1:3000";
// Vite loads this file as CJS under bun: the default export can arrive double-wrapped.
const m = mod as any;
const base = m.default?.default ?? m.default;

export default async (env: unknown) => {
	const cfg = await base(env);
	const proxy = Object.fromEntries(
		["/api", "/llms.txt", "/mcp", "/import-notion", "/attachments"].map((k) => [
			k,
			{ target, changeOrigin: true },
		]),
	);
	return { ...cfg, server: { ...cfg.server, proxy, allowedHosts: true } };
};
