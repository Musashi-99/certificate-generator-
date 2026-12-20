import type { Role } from "@prisma/client";
import { forbidden } from "./errors";

export type Actor = {
  id: string;
  name: string;
  email: string;
  role: Role;
  labs: { labId: string; canRevoke: boolean }[];
};

export const isSuper = (actor: Actor) => actor.role === "SUPER_ADMIN";
export const isAdmin = (actor: Actor) => actor.role !== "PROFESSOR";

export function requireRole(actor: Actor, ...roles: Role[]) {
  if (!roles.includes(actor.role)) throw forbidden();
}

export function hasLab(actor: Actor, labId: string) {
  return isSuper(actor) || actor.labs.some((l) => l.labId === labId);
}

export function requireLabAccess(actor: Actor, labId: string) {
  if (!hasLab(actor, labId)) throw forbidden("You are not assigned to this laboratory");
}

export function requireLabAdmin(actor: Actor, labId: string) {
  requireRole(actor, "SUPER_ADMIN", "LAB_ADMIN");
  requireLabAccess(actor, labId);
}

/** Prisma filter limiting a lab-owned table to the actor's laboratories. */
export function labScope(actor: Actor): { labId?: { in: string[] } } {
  return isSuper(actor) ? {} : { labId: { in: actor.labs.map((l) => l.labId) } };
}

/** Professors see what they issued; lab administrators see their laboratories. */
export function certificateScope(actor: Actor) {
  return actor.role === "PROFESSOR" ? { ...labScope(actor), issuedById: actor.id } : labScope(actor);
}

export function batchScope(actor: Actor) {
  return actor.role === "PROFESSOR" ? { ...labScope(actor), createdById: actor.id } : labScope(actor);
}

export function canRevoke(actor: Actor, cert: { labId: string; issuedById: string }) {
  if (isSuper(actor)) return true;
  const membership = actor.labs.find((l) => l.labId === cert.labId);
  if (!membership?.canRevoke) return false;
  return actor.role === "LAB_ADMIN" || cert.issuedById === actor.id;
}
