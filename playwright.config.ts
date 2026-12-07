import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  use: {
    baseURL: "http://localhost:3125",
    headless: true,
  },
  webServer: {
    command: "PORT=3125 npm run dev",
    url: "http://localhost:3125/api/health",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
