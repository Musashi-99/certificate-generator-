import { z } from "zod";
import { route } from "@/server/http";
import { getTemplate, saveDraft, versionHistory } from "@/server/services/templates";

export const GET = route({ auth: "user" }, async ({ actor, params }) => ({
  template: await getTemplate(actor, params.id),
  versions: actor.role === "PROFESSOR" ? [] : await versionHistory(actor, params.id),
}));
export const PATCH = route(
  { auth: ["SUPER_ADMIN", "LAB_ADMIN"], body: z.object({ name: z.string().max(100).optional(), layout: z.unknown() }) },
  async ({ actor, body, params }) => saveDraft(actor, params.id, body),
);
