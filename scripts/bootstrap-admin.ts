// One-time creation of the first Super Administrator. No password is ever set by this script.
import { parseArgs } from "node:util";
import { z } from "zod";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { issueAccountLink } from "@/server/services/users";

const { values } = parseArgs({ options: { email: { type: "string" }, name: { type: "string" } } });
const email = z.email().parse(values.email?.trim().toLowerCase());
const name = z.string().min(2).parse(values.name);

const existing = await db.user.findFirst({ where: { role: "SUPER_ADMIN", passwordHash: { not: null } } });
if (existing) {
  console.error("A Super Administrator already exists. Invite further administrators from the application.");
  process.exit(1);
}
const user = await db.user.upsert({
  where: { email },
  update: { role: "SUPER_ADMIN", name },
  create: { email, name, role: "SUPER_ADMIN" },
});
await audit({ action: "ADMIN_BOOTSTRAPPED", entity: "User", entityId: user.id });
const { link } = await issueAccountLink(user.id, "INVITE");
console.log(`\nOpen this link within 72 hours to set the administrator password:\n${link}\n`);
await db.$disconnect();
process.exit(0);
