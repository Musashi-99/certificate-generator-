import { z } from "zod";
import { env } from "@/lib/env";
import { audit } from "../audit";
import { createAuthToken } from "../auth";
import { type Actor, requireRole } from "../authz";
import { db } from "../db";
import { badRequest, conflict, notFound } from "../errors";
import { log } from "../log";
import { sendMail } from "./email";

export async function actorForUser(id: string): Promise<Actor | null> {
  const user = await db.user.findUnique({ where: { id }, include: { labs: true } });
  if (!user || user.status !== "ACTIVE") return null;
  return { id, name: user.name, email: user.email, role: user.role, labs: user.labs };
}

const roles = z.enum(["SUPER_ADMIN", "LAB_ADMIN", "PROFESSOR"]);
const assignments = z.array(z.object({ labId: z.string(), canRevoke: z.boolean().default(false) })).max(50);

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  name: z.string().trim().min(2).max(100),
  role: roles,
  labs: assignments.default([]),
});
export const updateUserSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  role: roles.optional(),
  labs: assignments.optional(),
});

async function deliverLink(email: string, name: string, path: string, subject: string) {
  const link = `${env.baseUrl}${path}`;
  // A plain login ID such as "admin" has no mailbox.
  if (!env.emailEnabled || !email.includes("@")) return { link, emailed: false };
  try {
    await sendMail({
      to: email,
      subject,
      heading: `Hello ${name}`,
      body: "Use this link to set your password. It can be used once.",
      link,
    });
    return { link, emailed: true };
  } catch (error) {
    log("error", "account_email_failed", { error: (error as Error).message });
    return { link, emailed: false };
  }
}

export async function issueAccountLink(userId: string, type: "INVITE" | "RESET") {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const token = await createAuthToken(userId, type);
  // The token sits in the URL fragment so it never reaches server or proxy logs.
  return deliverLink(user.email, user.name, `/set-password#${token}`, type === "INVITE" ? "You have been invited" : "Reset your password");
}

export async function inviteUser(actor: Actor, input: z.infer<typeof inviteSchema>) {
  requireRole(actor, "SUPER_ADMIN");
  if (await db.user.findUnique({ where: { email: input.email } })) throw conflict("A user with this email already exists");
  const user = await db.user.create({
    data: { email: input.email, name: input.name, role: input.role, labs: { create: input.labs } },
  });
  await audit({
    actorId: actor.id,
    action: "USER_INVITED",
    entity: "User",
    entityId: user.id,
    metadata: { role: input.role, labs: input.labs.map((l) => l.labId) },
  });
  return { user: { id: user.id }, ...(await issueAccountLink(user.id, "INVITE")) };
}

export async function updateUser(actor: Actor, id: string, input: z.infer<typeof updateUserSchema>) {
  requireRole(actor, "SUPER_ADMIN");
  const user = await db.user.findUnique({ where: { id } });
  if (!user) throw notFound("User");
  if (id === actor.id && (input.status === "SUSPENDED" || (input.role && input.role !== user.role))) {
    throw badRequest("You cannot suspend yourself or change your own role");
  }
  await db.$transaction(async (tx) => {
    const status = input.status === "ACTIVE" && !user.passwordHash ? "INVITED" : input.status;
    await tx.user.update({ where: { id }, data: { status, role: input.role } });
    if (input.labs) {
      await tx.professorLab.deleteMany({ where: { userId: id } });
      await tx.professorLab.createMany({ data: input.labs.map((l) => ({ ...l, userId: id })) });
      await audit(
        { actorId: actor.id, action: "LAB_ASSIGNMENTS_CHANGED", entity: "User", entityId: id, metadata: { labs: input.labs } },
        tx,
      );
    }
    if (input.status || input.role) {
      await audit(
        {
          actorId: actor.id,
          action: "USER_UPDATED",
          entity: "User",
          entityId: id,
          metadata: { status: input.status ?? null, role: input.role ?? null },
        },
        tx,
      );
    }
    if (input.status === "SUSPENDED" || input.role) await tx.session.deleteMany({ where: { userId: id } });
    if (input.status === "SUSPENDED") await tx.authToken.deleteMany({ where: { userId: id } });
  });
}

export async function resendLink(actor: Actor, id: string) {
  requireRole(actor, "SUPER_ADMIN");
  const user = await db.user.findUnique({ where: { id } });
  if (!user || user.status === "SUSPENDED") throw badRequest("This account cannot receive a link");
  const type = user.passwordHash ? "RESET" : "INVITE";
  await audit({ actorId: actor.id, action: "ACCOUNT_LINK_CREATED", entity: "User", entityId: id, metadata: { type } });
  return issueAccountLink(id, type);
}

export async function forgotPassword(email: string) {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (user?.status === "ACTIVE" && env.emailEnabled) await issueAccountLink(user.id, "RESET");
}
