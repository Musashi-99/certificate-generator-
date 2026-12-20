// Imports the supplied IEM/UEM IEDC artwork as a DRAFT template. It is never activated here:
// an administrator must confirm the institution's approval in the editor first.
import { readFile } from "node:fs/promises";
import { fieldSchema, type Layout } from "@/lib/layout";
import type { Actor } from "@/server/authz";
import { db } from "@/server/db";
import { saveDraft, uploadTemplate } from "@/server/services/templates";

const ARTWORK = "template/IEDC_Certificate_System/IEDC_Certificate_System/template/certificate_background.png";
const NAME = "IEDC Internship (supplied artwork)";

// Positions come from the supplied HTML template, which is 960 px wide; the page here is 842 pt wide.
const pt = (px: number) => Math.round(px * (842 / 960) * 10) / 10;
const field = (key: string, label: string, [x, y, width, height]: number[], extra: Record<string, unknown>) =>
  fieldSchema.parse({ id: extra.id ?? key, key, label, x: pt(x), y: pt(y), width: pt(width), height: pt(height), ...extra });

export const iedcLayout = (): Layout => {
  const body = { font: "open-sans", bold: true, fontSize: pt(13.4), minFontSize: 8, color: "#1d1d1d", wrap: true, lineHeight: 1.463 };
  return {
    fields: [
      field("certificate_number", "Certificate number", [696, 20, 212, 16], {
        font: "open-sans",
        bold: true,
        fontSize: pt(10.6),
        color: "#222222",
        align: "right",
      }),
      field("recipient_name", "Student name", [290, 306, 380, 60], {
        font: "script",
        fontSize: pt(46),
        minFontSize: pt(24),
        color: "#14285c",
      }),
      field("body_text", "Completion wording", [125, 382, 710, 61], {
        ...body,
        accentColor: "#1f3f7d",
        dateFormat: "DD.MM.YYYY",
        text: "Of {branch}, for the successful completion of the {programme_name} at the IEDC Lab of the Department of CST, CSIT, CSE (Cybersecurity), & CSE (Networks), University of Engineering and Management Kolkata, held from {start_date} to {end_date}.",
      }),
      field("closing_text", "Closing wording", [197.5, 450, 565, 41], {
        ...body,
        text: "The student demonstrated sincerity, a willingness to learn, and made meaningful contributions to the tasks assigned during the internship.",
      }),
      field("qr_code", "QR code", [44, 392, 70, 70], {}),
    ],
  };
};

const system: Actor = { id: "system-import", name: "Import", email: "", role: "SUPER_ADMIN", labs: [] };
const lab = await db.lab.upsert({ where: { code: "IEDC" }, update: {}, create: { code: "IEDC", name: "IEDC Lab" } });
for (const name of ["Summer Internship", "Winter Internship"]) {
  await db.programme.upsert({ where: { labId_name: { labId: lab.id, name } }, update: {}, create: { labId: lab.id, name } });
}
if (await db.template.count({ where: { labId: lab.id, name: NAME } })) {
  console.log("The template is already imported; nothing changed.");
} else {
  const template = await uploadTemplate(system, { labId: lab.id, name: NAME, buffer: await readFile(ARTWORK) });
  await saveDraft(system, template.id, { layout: iedcLayout() });
  console.log(`Imported as a draft (template ${template.id}). Review and activate it under Templates.`);
}
await db.$disconnect();
process.exit(0);
