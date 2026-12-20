import { rm } from "node:fs/promises";
import { createTestDatabase } from "./test-db";

export default async function setup() {
  const database = await createTestDatabase("test");
  const run = database.name;
  // Worker processes inherit these.
  process.env.DATABASE_URL = database.url;
  process.env.QUEUE_PREFIX = run;
  process.env.STORAGE_LOCAL_DIR = `.storage-test/${run}`;
  return async () => {
    await database.drop();
    await rm(`.storage-test/${run}`, { recursive: true, force: true });
  };
}
