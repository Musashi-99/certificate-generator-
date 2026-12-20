import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: "list",
  globalTeardown: "./tests/e2e/teardown.ts",
  use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3101", trace: "retain-on-failure", screenshot: "only-on-failure" },
  // Requires `npm run build` first.
  webServer: {
    command: "npx tsx tests/e2e/server.ts",
    url: "http://localhost:3101/api/health",
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: "pipe",
  },
});
