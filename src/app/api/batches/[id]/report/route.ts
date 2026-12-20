import { fileResponse, route } from "@/server/http";
import { batchReport } from "@/server/services/batches";

export const GET = route({ auth: "user" }, async ({ actor, params, query }) => {
  const report = await batchReport(actor, params.id, {
    format: query.get("format") === "xlsx" ? "xlsx" : "csv",
    failuresOnly: query.get("failures") === "1",
  });
  return fileResponse(new Uint8Array(report.body), report.type, report.fileName);
});
