import { verify } from "@node-rs/argon2";
import { z } from "zod";
import { audit } from "@/server/audit";
import { hashPassword, passwordSchema, SESSION_COOKIE, sha256 } from "@/server/auth";
import { db } from "@/server/db";
import { badRequest } from "@/server/errors";
import { readCookie, route } from "@/server/http";

const body = z.object({ current: z.string().max(200), password: passwordSchema });

export const POST = route({ auth: "user", body, limit: { name: "password", max: 10, seconds: 900 } }, async ({ actor, body, req }) => {
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!user.passwordHash || !(await verify(user.passwordHash, body.current))) throw badRequest("Current password is incorrect");
  await db.user.update({ where: { id: actor.id }, data: { passwordHash: await hashPassword(body.password) } });
  // Sign out every other device.
  const current = sha256(readCookie(req, SESSION_COOKIE) ?? "");
  await db.session.deleteMany({ where: { userId: actor.id, tokenHash: { not: current } } });
  await audit({ actorId: actor.id, action: "PASSWORD_CHANGED", entity: "User", entityId: actor.id });
});
