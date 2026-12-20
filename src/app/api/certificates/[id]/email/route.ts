import { route } from "@/server/http";
import { getCertificate } from "@/server/services/certificates";
import { queueCertificateEmail } from "@/server/services/email";

export const POST = route({ auth: "user", limit: { name: "email", max: 30, seconds: 600 } }, async ({ actor, params }) => {
  const { certificate } = await getCertificate(actor, params.id);
  await queueCertificateEmail(actor, certificate);
});
