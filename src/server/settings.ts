import { z } from "zod";
import { db } from "./db";

export const settingsSchema = z.object({
  institutionName: z.string().trim().min(1).max(120),
  showDatesPublicly: z.boolean(),
  supportContact: z.string().trim().max(160),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  institutionName: "IDC | Color Lab (development placeholder)",
  showDatesPublicly: true,
  supportContact: "",
};

export async function getSettings(): Promise<Settings> {
  const rows = await db.setting.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...stored });
}
