import { z } from "zod";
import { route } from "@/server/http";
import { activateTemplate, archiveTemplate, copyTemplate } from "@/server/services/templates";

const body = z.object({ action: z.enum(["activate", "archive", "version", "duplicate"]), institutionApproved: z.boolean().default(false) });

export const POST = route({ auth: ["SUPER_ADMIN", "LAB_ADMIN"], body }, async ({ actor, body, params }) => {
  if (body.action === "activate") return activateTemplate(actor, params.id, body.institutionApproved);
  if (body.action === "archive") return archiveTemplate(actor, params.id);
  return copyTemplate(actor, params.id, body.action === "duplicate");
});
