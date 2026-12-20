import { z } from "zod";
import { fileResponse, route } from "@/server/http";
import { sampleSheet } from "@/server/services/batches";
import { getTemplate } from "@/server/services/templates";

export const GET = route({ auth: "user" }, async ({ actor, query }) => {
  const format = z
    .enum(["csv", "xlsx"])
    .default("csv")
    .parse(query.get("format") ?? undefined);
  const templateId = query.get("templateId") || undefined;
  if (templateId) await getTemplate(actor, templateId);
  const type = format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return fileResponse(new Uint8Array(await sampleSheet(format, templateId)), type, `students-sample.${format}`);
});
