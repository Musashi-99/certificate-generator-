import { fileResponse, route } from "@/server/http";
import { templateBackgroundPng } from "@/server/services/templates";

export const GET = route({ auth: "user" }, async ({ actor, params }) =>
  fileResponse(new Uint8Array(await templateBackgroundPng(actor, params.id)), "image/png", "template.png", true),
);
