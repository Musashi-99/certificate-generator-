import { readUpload, route } from "@/server/http";
import { createBatch, listBatches } from "@/server/services/batches";

export const GET = route({ auth: "user" }, async ({ actor }) => listBatches(actor));
export const POST = route({ auth: "user", limit: { name: "upload", max: 30, seconds: 600 } }, async ({ actor, req }) => {
  const { buffer, fileName, fields } = await readUpload(req);
  const batch = await createBatch(actor, {
    labId: fields.labId ?? "",
    templateId: fields.templateId ?? "",
    programmeId: fields.programmeId,
    buffer,
    fileName,
  });
  return { id: batch.id };
});
