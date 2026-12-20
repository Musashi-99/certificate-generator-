import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    env: {
      APP_BASE_URL: "https://certificates.example.test",
      APP_TIMEZONE: "Asia/Kolkata",
      REDIS_URL: "redis://127.0.0.1:6390/1",
      STORAGE_DRIVER: "local",
      SMTP_URL: "json:",
      EMAIL_FROM: "certificates@example.test",
      MAX_BATCH_ROWS: "500",
      LOG_SILENT: "1",
    },
  },
});
