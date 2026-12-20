// Starts an isolated app + worker on port 3101 with a brand-new database for one E2E run.
import { execSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { placeholderArtwork } from "@/server/dev/placeholder";
import { createTestDatabase } from "../test-db";

const database = await createTestDatabase("e2e");
const env = {
  ...process.env,
  APP_BASE_URL: "http://localhost:3101",
  APP_TIMEZONE: "Asia/Kolkata",
  DATABASE_URL: database.url,
  REDIS_URL: "redis://127.0.0.1:6390/2",
  QUEUE_PREFIX: database.name,
  STORAGE_DRIVER: "local",
  STORAGE_LOCAL_DIR: `.storage-test/${database.name}`,
  SMTP_URL: "",
  EMAIL_FROM: "",
};

const output = execSync('npx tsx scripts/bootstrap-admin.ts --email admin@example.test --name "Asha Admin"', { env }).toString();
mkdirSync(".e2e", { recursive: true });
writeFileSync(".e2e/template.pdf", await placeholderArtwork());
writeFileSync(".e2e/state.json", JSON.stringify({ adminLink: /http\S+#\S+/.exec(output)![0], database: database.name }));

spawn(process.execPath, ["--import", "tsx", "src/workers/index.ts"], { env, stdio: "inherit" });
spawn(process.execPath, ["scripts/next.mjs", "start", "-p", "3101"], { env, stdio: "inherit" });
