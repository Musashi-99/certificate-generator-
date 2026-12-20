import { readFile, rm } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

export default async function teardown() {
  const { database } = JSON.parse(await readFile(".e2e/state.json", "utf8"));
  if (!/^certs_e2e_\d+_\d+$/.test(database)) return;
  const admin = new PrismaClient({ datasourceUrl: "postgresql://certs:certs-local-only@127.0.0.1:5440/certs" });
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.$disconnect();
  await rm(`.storage-test/${database}`, { recursive: true, force: true });
}
