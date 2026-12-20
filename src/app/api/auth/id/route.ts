import { verify } from "@node-rs/argon2";
import { z } from "zod";
import { audit } from "@/server/audit";
import { loginIdSchema } from "@/server/auth";
import { requireRole } from "@/server/authz";
import { db } from "@/server/db";
import { badRequest, conflict } from "@/server/errors";
import { route } from "@/server/http";

const body = z.object({ current: z.string().max(200), id: loginIdSchema });

export const POST = route({ auth: "user", body, limit: { name: "login-id", max: 10, seconds: 900 } }, async ({ actor, body }) => {
  // Only the Super Administrator: others are identified by the address they were invited with.
  requireRole(actor, "SUPER_ADMIN");
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!user.passwordHash || !(await verify(user.passwordHash, body.current))) throw badRequest("Current password is incorrect");
  const taken = await db.user.findUnique({ where: { email: body.id } });
  if (taken && taken.id !== actor.id) throw conflict("This ID is already in use");
  await db.user.update({ where: { id: actor.id }, data: { email: body.id } });
  await audit({ actorId: actor.id, action: "LOGIN_ID_CHANGED", entity: "User", entityId: actor.id });
});
