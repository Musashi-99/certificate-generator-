import { INSTITUTION_NAME } from "@/lib/institution";
import { z } from "zod";
import { db } from "./db";

export const settingsSchema = z.object({
  institutionName: z.string().trim().min(1).max(200),
  showDatesPublicly: z.boolean(),
  supportContact: z.string().trim().max(160),
  qrDefault: z.boolean(),
  professorsMayChooseQr: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  institutionName: INSTITUTION_NAME,
  showDatesPublicly: true,
  supportContact: "",
  qrDefault: true,
  professorsMayChooseQr: false,
};

export async function getSettings(): Promise<Settings> {
  const rows = await db.setting.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...stored });
}
