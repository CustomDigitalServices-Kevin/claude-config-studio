import { defineConfig, devices } from "@playwright/test";

/**
 * E2E navigateur reel (headless Chromium, independant du profil msedge du MCP).
 * Tests isoles dans `e2e/` (hors `src/`) pour ne pas croiser Vitest (`src/**`).
 * CI runs the production build through Vite's preview API on port 4173.
 * Local E2E reuses the development server on port 5173.
 */
const isCI = !!process.env.CI;
const baseURL = isCI ? "http://127.0.0.1:4173" : "http://localhost:5173";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: isCI
      ? `npm run build && node scripts/playwright-server.mjs ${baseURL}`
      : "npm run dev",
    url: baseURL,
    stdout: "pipe",
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
