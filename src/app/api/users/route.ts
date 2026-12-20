import { db } from "@/server/db";
import { route } from "@/server/http";
import { inviteSchema, inviteUser } from "@/server/services/users";

export const GET = route({ auth: ["SUPER_ADMIN"] }, async () =>
  db.user.findMany({ select: { id: true, name: true, email: true, role: true, status: true, labs: true }, orderBy: { name: "asc" } }),
);
export const POST = route({ auth: ["SUPER_ADMIN"], body: inviteSchema }, async ({ actor, body }) => inviteUser(actor, body));
