import { readTemplateUpload, route } from "@/server/http";
import { readPackage } from "@/server/pdf/package";
import { listTemplates, uploadTemplate } from "@/server/services/templates";

export const GET = route({ auth: "user" }, async ({ actor, query }) => listTemplates(actor, { labId: query.get("labId") ?? undefined }));
export const POST = route(
  { auth: ["SUPER_ADMIN", "LAB_ADMIN"], limit: { name: "upload", max: 30, seconds: 600 } },
  async ({ actor, req }) => {
    const { files, fields, assets: extra } = await readTemplateUpload(req);
    const { buffer, assets: found } = readPackage(files);
    // Files chosen separately as assets replace same-named ones from the package.
    const assets = [...found, ...extra];
    const { labId = "", name = "", replaces } = fields;
    return uploadTemplate(actor, { labId, name, buffer, assets, replaces: replaces || undefined });
  },
);
