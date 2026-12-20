// Creates the default Super Administrator (ID "admin"). Change both values after the first sign-in.
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/auth";
import { db } from "@/server/db";

const id = "admin";
const password = "12345678";

// Without --force this only runs on a fresh system, so a renamed default account does not come back.
const where = process.argv.includes("--force") ? { email: id } : { role: "SUPER_ADMIN" as const, passwordHash: { not: null } };
if (await db.user.findFirst({ where })) {
  console.error("An administrator already exists. Nothing was changed.");
  process.exit(1);
}
const user = await db.user.create({
  data: { email: id, name: "Administrator", role: "SUPER_ADMIN", status: "ACTIVE", passwordHash: await hashPassword(password) },
});
await audit({ action: "ADMIN_BOOTSTRAPPED", entity: "User", entityId: user.id });
console.log(`Default administrator created. ID: ${id}  Password: ${password}\nChange both under Account settings.`);
await db.$disconnect();
process.exit(0);
