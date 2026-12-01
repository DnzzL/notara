import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// packages/app registered /sw.js on every browser that visited it. Until that
// worker is replaced, those users keep being served the old front from its
// precache. This one replaces it, wipes its caches, unregisters itself and
// reloads the open tabs onto the new front. Emitted rather than put in public/
// because publicDir is packages/app's.
const retireOldServiceWorker = (): Plugin => ({
	name: "retire-old-service-worker",
	generateBundle() {
		this.emitFile({
			type: "asset",
			fileName: "sw.js",
			source: `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) await caches.delete(key);
			await self.registration.unregister();
			for (const client of await self.clients.matchAll({ type: "window" }))
				client.navigate(client.url);
		})(),
	);
});
`,
		});
	},
});

// Installable, not offline: the manifest lets the browser offer "add to home
// screen", but no service worker caches anything (see the plugin above).
// Mirrors the manifest packages/app's VitePWA generates; icons come from its public/.
const webManifest = (): Plugin => ({
	name: "web-manifest",
	generateBundle() {
		this.emitFile({
			type: "asset",
			fileName: "manifest.webmanifest",
			source: JSON.stringify({
				name: "Notara",
				short_name: "Notara",
				description:
					"Your second brain — pages, databases, and rich documents.",
				theme_color: "#ffffff",
				background_color: "#ffffff",
				display: "standalone",
				start_url: "/",
				scope: "/",
				categories: ["productivity", "notes"],
				icons: [
					{ src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
					{ src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
					{ src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
					{
						src: "maskable-icon-512x512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "maskable",
					},
				],
			}),
		});
	},
});

// Dev server proxies /api to the Notara server so cookies stay same-origin.
export default defineConfig({
	// Same static assets as the shipping app (landing hero video, icons).
	publicDir: "../app/public",
	plugins: [tailwindcss(), retireOldServiceWorker(), webManifest()],
	server: {
		port: 5174,
		// /api is RPC + auth + REST; /import-notion and /health are the two
		// top-level routes the settings slice also calls; the agents page reads
		// the operation list from /llms.txt; uploaded files are /attachments.
		proxy: Object.fromEntries(
			["/api", "/import-notion", "/health", "/llms.txt", "/attachments"].map(
				(path) => [path, process.env.NOTARA_SERVER ?? "http://localhost:3000"],
			),
		),
	},
});
