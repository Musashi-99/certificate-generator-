import { route } from "@/server/http";
import { getCertificate } from "@/server/services/certificates";

export const GET = route({ auth: "user" }, async ({ actor, params }) => {
  const { certificate, ...rest } = await getCertificate(actor, params.id);
  const { fileKey: _file, lockToken: _lock, ...safe } = certificate;
  return { certificate: safe, ...rest };
});
