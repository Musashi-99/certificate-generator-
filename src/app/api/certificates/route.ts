import { z } from "zod";
import { route } from "@/server/http";
import { issueCertificate, issueSchema, listCertificates } from "@/server/services/certificates";

export const GET = route({ auth: "user" }, async ({ actor, query }) => listCertificates(actor, Object.fromEntries(query)));

export const POST = route(
  { auth: "user", body: z.record(z.string(), z.unknown()), limit: { name: "issue", max: 60, seconds: 60 } },
  async ({ actor, body, req }) => {
    const idempotencyKey = z.uuid("Idempotency-Key header must be a UUID").parse(req.headers.get("idempotency-key"));
    issueSchema.parse(body);
    const certificate = await issueCertificate(actor, body, { idempotencyKey, sendEmail: body.sendEmail === true });
    return { id: certificate.id, certificateNumber: certificate.certificateNumber, status: certificate.status };
  },
);
