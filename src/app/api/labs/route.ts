import { route } from "@/server/http";
import { createLab, labSchema, listLabs } from "@/server/services/labs";

export const GET = route({ auth: "user" }, async ({ actor }) => listLabs(actor));
export const POST = route({ auth: ["SUPER_ADMIN"], body: labSchema }, async ({ actor, body }) => createLab(actor, body));
