import { z } from "zod";
import { route } from "@/server/http";
import { activateTemplate, archiveTemplate, copyTemplate, deactivateTemplate, setTemplateOptions } from "@/server/services/templates";

const body = z.object({
  action: z.enum(["activate", "deactivate", "archive", "version", "duplicate", "options"]),
  institutionApproved: z.boolean().default(false),
  programmeId: z.string().default(""),
  qr: z.enum(["", "on", "off"]).default(""),
});

export const POST = route({ auth: ["SUPER_ADMIN", "LAB_ADMIN"], body }, async ({ actor, body, params }) => {
  if (body.action === "activate") return activateTemplate(actor, params.id, body.institutionApproved);
  if (body.action === "deactivate") return deactivateTemplate(actor, params.id);
  if (body.action === "archive") return archiveTemplate(actor, params.id);
  if (body.action === "options") {
    const qrEnabled = body.qr === "" ? null : body.qr === "on";
    return setTemplateOptions(actor, params.id, { programmeId: body.programmeId || null, qrEnabled });
  }
  return copyTemplate(actor, params.id, body.action === "duplicate");
});
