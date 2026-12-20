// Each test run gets its own new database and removes only that one, so no existing data is touched.
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const SERVER = "postgresql://certs:certs-local-only@127.0.0.1:5440";

export async function createTestDatabase(kind: "test" | "e2e") {
  const name = `certs_${kind}_${Date.now()}_${process.pid}`;
  const admin = new PrismaClient({ datasourceUrl: `${SERVER}/certs` });
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  const url = `${SERVER}/${name}`;
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  return {
    url,
    name,
    async drop() {
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.$disconnect();
    },
  };
}
