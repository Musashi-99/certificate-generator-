import { env } from "@/lib/env";
import { inputFields, layoutSchema } from "@/lib/layout";
import type { Actor } from "../authz";
import { hasQrField, mayChooseQr, qrDefaultFor } from "../qr";
import { getSettings } from "../settings";
import { listLabs, listProgrammes } from "./labs";
import { listTemplates } from "./templates";

/** Choices for the issue and bulk screens: assigned active labs, their active templates and programmes. */
export async function issueOptions(actor: Actor) {
  const [settings, labs, templates, programmes] = await Promise.all([
    getSettings(),
    listLabs(actor),
    listTemplates(actor, { status: "ACTIVE" }),
    listProgrammes(actor),
  ]);
  return {
    labs: labs.filter((l) => l.active).map((l) => ({ id: l.id, name: l.name })),
    templates: templates
      .filter((t) => t.status === "ACTIVE")
      .map((t) => {
        const layout = layoutSchema.parse(t.layout);
        return {
          id: t.id,
          labId: t.labId,
          programmeId: t.programmeId,
          name: t.name,
          version: t.version,
          custom: inputFields(layout),
          qr: { available: hasQrField(layout), enabled: qrDefaultFor(t, layout, settings) },
        };
      }),
    programmes: programmes.filter((p) => p.active).map((p) => ({ id: p.id, labId: p.labId, name: p.name })),
    emailEnabled: env.emailEnabled,
    canChooseQr: mayChooseQr(actor, settings),
  };
}
