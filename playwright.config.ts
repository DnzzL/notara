import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  // Serial unless a project says otherwise: the one project left brings its
  // own users and workspace per test, and turns parallelism back on.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
    // Animations are the difference between a locator that resolves and one
    // Playwright will actually click: it waits for two stable frames, and a
    // card that pops in on every mount never gives it two. The app already
    // honours this for its landing-page reveals.
    reducedMotion: "reduce",
  },
  projects: [
    {
      // Specs that sign up their own users and get a fresh workspace per test,
      // so they need neither a shared auth session nor serial execution. The
      // name is historical: the distinguishing property is bringing your own
      // session, not having several of them.
      name: "multiuser",
      testMatch: /(multiuser|rest)-.*\.spec\.ts/,
      // Drive the old React front's DOM (`.block-node`, `.ProseMirror` hooks the
      // Effect UI front does not have). Kept as the inventory of flows to port;
      // not run until they are (NOT-244).
      testIgnore: /multiuser-(concurrent|editor-lists|editor-shortcuts|editor-undo|live-sync|locks|presence)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
      fullyParallel: true,
    },
  ],
  webServer: {
    // .env is a developer convenience and does not exist in CI, where the job
    // supplies the environment directly — so sourcing it must not be able to
    // stop the server from starting.
    command:
      "set -a && [ -f .env ] && . ./.env; set +a; cd packages/server && bun src/index.ts & cd packages/app-effectui && bunx vite",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 120 * 1000,
  },
});
