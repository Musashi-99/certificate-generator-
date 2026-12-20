import { fileResponse, route } from "@/server/http";
import { downloadCertificate } from "@/server/services/certificates";

export const GET = route({ auth: "user" }, async ({ actor, params, query }) => {
  const { pdf, fileName } = await downloadCertificate(actor, params.id);
  return fileResponse(new Uint8Array(pdf), "application/pdf", fileName, query.get("inline") === "1");
});
