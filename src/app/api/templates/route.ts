import { readUpload, route } from "@/server/http";
import { listTemplates, uploadTemplate } from "@/server/services/templates";

export const GET = route({ auth: "user" }, async ({ actor, query }) => listTemplates(actor, { labId: query.get("labId") ?? undefined }));
export const POST = route(
  { auth: ["SUPER_ADMIN", "LAB_ADMIN"], limit: { name: "upload", max: 30, seconds: 600 } },
  async ({ actor, req }) => {
    const { buffer, fields } = await readUpload(req);
    return uploadTemplate(actor, { labId: fields.labId ?? "", name: fields.name ?? "", buffer });
  },
);
