import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { route } from "@/server/http";
import { getSettings, settingsSchema } from "@/server/settings";

export const GET = route({ auth: ["SUPER_ADMIN"] }, async () => getSettings());
export const PATCH = route({ auth: ["SUPER_ADMIN"], body: settingsSchema }, async ({ actor, body }) => {
  await db.$transaction(
    Object.entries(body).map(([key, value]) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })),
  );
  await audit({ actorId: actor.id, action: "SETTINGS_CHANGED", entity: "Setting", metadata: body });
});
