import { z } from "zod";
import { route } from "@/server/http";
import { revokeCertificate } from "@/server/services/certificates";

export const POST = route({ auth: "user", body: z.object({ reason: z.string() }) }, async ({ actor, body, params }) =>
  revokeCertificate(actor, params.id, body.reason),
);
