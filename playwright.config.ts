import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3115",
    channel: "msedge",
    headless: true,
    actionTimeout: 8000,
  },
  webServer: {
    command: "pnpm start -p 3115",
    url: "http://127.0.0.1:3115/api/v1/health",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
