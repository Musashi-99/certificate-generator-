import { z } from "zod";
import { route } from "@/server/http";
import { updateLab } from "@/server/services/labs";

const body = z.object({ name: z.string().trim().min(2).max(100).optional(), active: z.boolean().optional() });
export const PATCH = route({ auth: ["SUPER_ADMIN"], body }, async ({ actor, body, params }) => updateLab(actor, params.id, body));
