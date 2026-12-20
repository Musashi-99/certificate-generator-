import { route } from "@/server/http";
import { programmeUpdateSchema, updateProgramme } from "@/server/services/labs";

export const PATCH = route({ auth: ["SUPER_ADMIN", "LAB_ADMIN"], body: programmeUpdateSchema }, async ({ actor, body, params }) =>
  updateProgramme(actor, params.id, body),
);
