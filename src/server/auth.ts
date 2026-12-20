import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { TokenType } from "@prisma/client";
import { z } from "zod";
import type { Actor } from "./authz";
import { audit } from "./audit";
import { db } from "./db";
import { AppError, badRequest } from "./errors";

export const SESSION_COOKIE = "cert_session";
export const SESSION_HOURS = 12;

export const passwordSchema = z.string().min(12, "Use at least 12 characters").max(200);

export const loginIdSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(200)
  .regex(/^\S+$/, "The ID cannot contain spaces");

export const sha256 = (value: string | Buffer | Uint8Array) => createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

// Argon2id is the library default.
export const hashPassword = (password: string) => hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
let dummyHash: Promise<string> | undefined;

export async function login(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  dummyHash ??= hashPassword(newToken());
  const ok = await verify(user?.passwordHash ?? (await dummyHash), password);
  if (!user || !ok || user.status !== "ACTIVE") {
    throw new AppError(401, "BAD_CREDENTIALS", "ID or password is incorrect");
  }
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await db.session.create({ data: { tokenHash: sha256(token), userId: user.id, expiresAt } });
  await db.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
  return { token, expiresAt };
}

export async function actorForToken(token: string | undefined): Promise<Actor | null> {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { labs: true } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") return null;
  const { id, name, email, role, labs } = session.user;
  return { id, name, email, role, labs: labs.map((l) => ({ labId: l.labId, canRevoke: l.canRevoke })) };
}

export const logout = (token: string) => db.session.deleteMany({ where: { tokenHash: sha256(token) } });

export async function createAuthToken(userId: string, type: TokenType) {
  const token = newToken();
  const hours = type === "INVITE" ? 72 : 2;
  await db.authToken.deleteMany({ where: { userId, type, usedAt: null } });
  await db.authToken.create({
    data: { tokenHash: sha256(token), type, userId, expiresAt: new Date(Date.now() + hours * 3600_000) },
  });
  return token;
}

/** Accepts an invitation or password reset. Each link works once. */
export async function setPasswordWithToken(token: string, password: string) {
  passwordSchema.parse(password);
  const tokenHash = sha256(token);
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const claimed = await tx.authToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw badRequest("This link is invalid or has expired");
    const record = await tx.authToken.findUniqueOrThrow({ where: { tokenHash }, include: { user: true } });
    if (record.user.status === "SUSPENDED") throw badRequest("This account is suspended");
    await tx.user.update({ where: { id: record.userId }, data: { passwordHash, status: "ACTIVE" } });
    await tx.session.deleteMany({ where: { userId: record.userId } });
    await audit(
      {
        actorId: record.userId,
        action: record.type === "INVITE" ? "INVITE_ACCEPTED" : "PASSWORD_RESET",
        entity: "User",
        entityId: record.userId,
      },
      tx,
    );
  });
}
