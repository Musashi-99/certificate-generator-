import { route } from "@/server/http";
import { verifyCertificate } from "@/server/services/verification";

export const GET = route({ auth: "public", limit: { name: "verify", max: 30, seconds: 60 } }, async ({ params }) => {
  const result = await verifyCertificate(params.number);
  return Response.json(result, { status: result.result === "UNAVAILABLE" ? 503 : 200, headers: { "cache-control": "no-store" } });
});
