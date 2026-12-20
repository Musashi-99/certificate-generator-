import { z } from "zod";
import { fileResponse, route } from "@/server/http";
import { pdfToPng } from "@/server/pdf/raster";
import { previewTemplate } from "@/server/services/templates";

const body = z.object({ layout: z.unknown().optional(), values: z.record(z.string(), z.string().max(200)).optional() });

export const POST = route(
  { auth: ["SUPER_ADMIN", "LAB_ADMIN"], body, limit: { name: "preview", max: 60, seconds: 60 } },
  async ({ actor, body, params }) => {
    const pdf = await previewTemplate(actor, params.id, body.layout, body.values);
    return fileResponse(new Uint8Array(await pdfToPng(pdf)), "image/png", "preview.png", true);
  },
);
