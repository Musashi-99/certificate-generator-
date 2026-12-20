import { fileResponse, route } from "@/server/http";
import { templateSource } from "@/server/services/templates";

/** Always sent as a download so uploaded HTML is never run in the application's origin. */
export const GET = route({ auth: ["SUPER_ADMIN", "LAB_ADMIN"] }, async ({ actor, params, query }) => {
  const file = await templateSource(actor, params.id, query.get("asset") ?? undefined);
  return fileResponse(new Uint8Array(file.body), "application/octet-stream", file.name);
});
