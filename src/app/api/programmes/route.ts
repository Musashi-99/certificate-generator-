import { route } from "@/server/http";
import { createProgramme, listProgrammes, programmeSchema } from "@/server/services/labs";

export const GET = route({ auth: "user" }, async ({ actor, query }) => listProgrammes(actor, query.get("labId") ?? undefined));
export const POST = route({ auth: ["SUPER_ADMIN", "LAB_ADMIN"], body: programmeSchema }, async ({ actor, body }) =>
  createProgramme(actor, body),
);
