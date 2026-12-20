import { z } from "zod";
import { audit } from "../audit";
import { type Actor, isSuper, requireLabAdmin, requireRole } from "../authz";
import { db } from "../db";
import { notFound } from "../errors";

export const labSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.string().regex(/^[A-Z0-9]{2,8}$/, "Code must be 2-8 letters or digits")),
  active: z.boolean().default(true),
});
export const programmeSchema = z.object({ labId: z.string().min(1), name: z.string().trim().min(2).max(120) });
export const programmeUpdateSchema = z.object({ name: z.string().trim().min(2).max(120).optional(), active: z.boolean().optional() });

export function listLabs(actor: Actor) {
  return db.lab.findMany({
    where: isSuper(actor) ? {} : { id: { in: actor.labs.map((l) => l.labId) } },
    include: { _count: { select: { members: true, certificates: true, templates: true } } },
    orderBy: { name: "asc" },
  });
}

export async function createLab(actor: Actor, input: z.infer<typeof labSchema>) {
  requireRole(actor, "SUPER_ADMIN");
  const lab = await db.lab.create({ data: input });
  await audit({ actorId: actor.id, action: "LAB_CREATED", entity: "Lab", entityId: lab.id, labId: lab.id, metadata: { code: lab.code } });
  return lab;
}

/** The code is part of issued certificate numbers, so it cannot be changed. */
export async function updateLab(actor: Actor, id: string, input: { name?: string; active?: boolean }) {
  requireRole(actor, "SUPER_ADMIN");
  const lab = await db.lab.update({ where: { id }, data: { name: input.name, active: input.active } });
  await audit({ actorId: actor.id, action: "LAB_UPDATED", entity: "Lab", entityId: id, labId: id, metadata: input });
  return lab;
}

export function listProgrammes(actor: Actor, labId?: string) {
  return db.programme.findMany({
    where: {
      AND: [isSuper(actor) ? {} : { labId: { in: actor.labs.map((l) => l.labId) } }, labId ? { labId } : {}],
      active: actor.role === "PROFESSOR" ? true : undefined,
    },
    include: { lab: true },
    orderBy: [{ lab: { name: "asc" } }, { name: "asc" }],
  });
}

export async function createProgramme(actor: Actor, input: z.infer<typeof programmeSchema>) {
  requireLabAdmin(actor, input.labId);
  const programme = await db.programme.create({ data: input });
  await audit({
    actorId: actor.id,
    action: "PROGRAMME_CREATED",
    entity: "Programme",
    entityId: programme.id,
    labId: input.labId,
    metadata: { name: input.name },
  });
  return programme;
}

export async function updateProgramme(actor: Actor, id: string, input: z.infer<typeof programmeUpdateSchema>) {
  const programme = await db.programme.findUnique({ where: { id } });
  if (!programme) throw notFound("Programme");
  requireLabAdmin(actor, programme.labId);
  await db.programme.update({ where: { id }, data: input });
  await audit({
    actorId: actor.id,
    action: "PROGRAMME_UPDATED",
    entity: "Programme",
    entityId: id,
    labId: programme.labId,
    metadata: input,
  });
}
