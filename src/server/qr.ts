import type { Layout } from "@/lib/layout";
import type { Actor } from "./authz";
import { badRequest, forbidden } from "./errors";
import { getSettings, type Settings } from "./settings";

export const hasQrField = (layout: Layout) => layout.fields.some((f) => f.key === "qr_code");

/** The template's setting wins over the institution default; without a QR position there is no QR. */
export const qrDefaultFor = (template: { qrEnabled: boolean | null }, layout: Layout, settings: Settings) =>
  hasQrField(layout) && (template.qrEnabled ?? settings.qrDefault);

export const mayChooseQr = (actor: Actor, settings: Settings) => actor.role !== "PROFESSOR" || settings.professorsMayChooseQr;

/** `trusted` is used for bulk rows, whose choice was authorised when the batch was confirmed. */
export async function resolveQr(
  actor: Actor,
  template: { qrEnabled: boolean | null },
  layout: Layout,
  requested: boolean | undefined,
  trusted = false,
) {
  const settings = await getSettings();
  const fallback = qrDefaultFor(template, layout, settings);
  if (requested === undefined || requested === fallback) return fallback;
  if (!trusted && !mayChooseQr(actor, settings)) throw forbidden("You are not permitted to change the QR code setting");
  if (requested && !hasQrField(layout)) throw badRequest("This template has no QR code position");
  return requested;
}

export const withQr = <T extends Layout>(layout: T, enabled: boolean): T =>
  enabled ? layout : { ...layout, fields: layout.fields.filter((f) => f.key !== "qr_code") };
