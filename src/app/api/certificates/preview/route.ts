import { z } from "zod";
import { fileResponse, route } from "@/server/http";
import { previewCertificate } from "@/server/services/certificates";

export const POST = route(
  { auth: "user", body: z.record(z.string(), z.unknown()), limit: { name: "preview", max: 60, seconds: 60 } },
  async ({ actor, body }) => fileResponse(new Uint8Array(await previewCertificate(actor, body)), "image/png", "preview.png", true),
);
