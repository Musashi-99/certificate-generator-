// Development starting data: two laboratories, two programmes each and a DRAFT placeholder template.
// It creates no users and no certificates.
import { audit } from "@/server/audit";
import type { Actor } from "@/server/authz";
import { db } from "@/server/db";
import { placeholderArtwork, placeholderLayout } from "@/server/dev/placeholder";
import { saveDraft, uploadTemplate } from "@/server/services/templates";

if (process.env.NODE_ENV === "production") throw new Error("The development seed must not run in production");

const system: Actor = { id: "system-seed", name: "Seed", email: "", role: "SUPER_ADMIN", labs: [] };

for (const [code, name] of [
  ["IDC", "IDC Lab"],
  ["CLR", "Color Lab"],
]) {
  const lab = await db.lab.upsert({ where: { code }, update: {}, create: { code, name } });
  for (const programme of ["Summer Internship", "Winter Internship"]) {
    await db.programme.upsert({
      where: { labId_name: { labId: lab.id, name: programme } },
      update: {},
      create: { labId: lab.id, name: programme },
    });
  }
  if (!(await db.template.count({ where: { labId: lab.id } }))) {
    const template = await uploadTemplate(system, { labId: lab.id, name: "Development placeholder", buffer: await placeholderArtwork() });
    await saveDraft(system, template.id, { layout: placeholderLayout() });
  }
}
await audit({ action: "SEED_RUN", entity: "System" });
console.log("Seeded laboratories, programmes and draft placeholder templates.");
await db.$disconnect();
process.exit(0);
