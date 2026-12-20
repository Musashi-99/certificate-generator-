import { z } from "zod";
import { DATE_FORMATS } from "./dates";

export const BUILTIN_KEYS = [
  "recipient_name",
  "certificate_number",
  "programme_name",
  "laboratory_name",
  "start_date",
  "end_date",
  "issue_date",
  "qr_code",
] as const;

export const FONT_FAMILIES = ["sans", "serif", "script", "open-sans"] as const;

export const fieldSchema = z.object({
  id: z.string().min(1).max(60),
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "Use lower-case letters, digits and underscores"),
  label: z.string().trim().min(1).max(60),
  x: z.number().min(0).max(5000),
  y: z.number().min(0).max(5000),
  width: z.number().min(8).max(5000),
  height: z.number().min(6).max(5000),
  font: z.enum(FONT_FAMILIES).default("sans"),
  bold: z.boolean().default(false),
  fontSize: z.number().min(4).max(200).default(18),
  minFontSize: z.number().min(4).max(200).default(8),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#102653"),
  align: z.enum(["left", "center", "right"]).default("center"),
  autoFit: z.boolean().default(true),
  wrap: z.boolean().default(false),
  lineHeight: z.number().min(0.8).max(3).default(1.2),
  dateFormat: z.enum(DATE_FORMATS).default("DD MMMM YYYY"),
  required: z.boolean().default(false),
  /** Fixed wording with {placeholders}, e.g. "from {start_date} to {end_date}". */
  text: z.string().max(1000).optional(),
  /** Colour of the filled-in values inside `text`. */
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

export const layoutSchema = z.object({ fields: z.array(fieldSchema).max(40) });

export type Field = z.infer<typeof fieldSchema>;
export type Layout = z.infer<typeof layoutSchema>;

export const isCustomKey = (key: string) => !(BUILTIN_KEYS as readonly string[]).includes(key);

export const placeholdersIn = (text: string) => [...text.matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map((m) => m[1]);

/** Extra values the issuer must type: custom fields, and custom placeholders used inside wording. */
export function inputFields(layout: Layout) {
  const inputs = new Map<string, { key: string; label: string; required: boolean }>();
  for (const f of layout.fields) {
    if (f.text !== undefined) {
      for (const key of placeholdersIn(f.text).filter((k) => isCustomKey(k))) {
        // A value missing from the middle of a sentence would print broken wording.
        const label = key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
        inputs.set(key, { key, label: inputs.get(key)?.label ?? label, required: true });
      }
    } else if (isCustomKey(f.key)) {
      inputs.set(f.key, { key: f.key, label: f.label, required: f.required || Boolean(inputs.get(f.key)?.required) });
    }
  }
  return [...inputs.values()];
}

/** Returns problems that would make a layout unsafe to save against a page. */
export function layoutErrors(layout: Layout, page: { width: number; height: number }, forActivation = false, requireQr = true): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const f of layout.fields) {
    if (ids.has(f.id)) errors.push(`Duplicate field id ${f.id}`);
    ids.add(f.id);
    if (f.x + f.width > page.width + 0.5 || f.y + f.height > page.height + 0.5) {
      errors.push(`${f.label} extends outside the page`);
    }
    if (f.text !== undefined && placeholdersIn(f.text).includes("qr_code"))
      errors.push(`${f.label}: a QR code cannot be placed inside text`);
    if (f.minFontSize > f.fontSize) errors.push(`${f.label}: minimum font size is larger than font size`);
  }
  if (forActivation) {
    for (const key of ["recipient_name", "certificate_number", ...(requireQr ? ["qr_code"] : [])]) {
      const printed = layout.fields.some((f) => f.key === key || (key !== "qr_code" && placeholdersIn(f.text ?? "").includes(key)));
      if (!printed) errors.push(`An active template needs the ${key} field`);
    }
    const qr = layout.fields.find((f) => f.key === "qr_code");
    if (qr && Math.min(qr.width, qr.height) < 50) errors.push("The QR code must be at least 50 pt to scan reliably");
  }
  return errors;
}
