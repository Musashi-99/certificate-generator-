import { fileResponse, route } from "@/server/http";
import { batchPrintPdf } from "@/server/services/batches";

export const GET = route({ auth: "user" }, async ({ actor, params }) => {
  const { body, fileName } = await batchPrintPdf(actor, params.id);
  return fileResponse(body, "application/pdf", fileName, true);
});
