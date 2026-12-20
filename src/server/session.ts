import type { Role } from "@prisma/client";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { actorForToken, SESSION_COOKIE } from "./auth";
import type { Actor } from "./authz";
import { AppError } from "./errors";

/** For server components: the signed-in user, or a redirect to sign-in. */
export async function pageActor(...roles: Role[]): Promise<Actor> {
  const actor = await actorForToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!actor) redirect("/login");
  if (roles.length && !roles.includes(actor.role)) redirect("/access-denied");
  return actor;
}

/** Turns service "not found" and "forbidden" errors into the matching page. */
export async function orDeny<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    if (error instanceof AppError && error.status === 403) redirect("/access-denied");
    throw error;
  }
}
