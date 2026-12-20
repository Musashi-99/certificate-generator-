// Development-only artwork and layout. It deliberately carries no institution logo, seal or signature.
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { fieldSchema, type Layout } from "@/lib/layout";

export async function placeholderArtwork(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([842, 595]);
  const regular = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const navy = rgb(0.06, 0.15, 0.33);
  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: navy, borderWidth: 2 });
  const centre = (text: string, y: number, size: number, font = regular, color = navy) =>
    page.drawText(text, { x: (842 - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
  centre("DEVELOPMENT PLACEHOLDER - NOT AN OFFICIAL CERTIFICATE", 540, 12, bold, rgb(0.75, 0.1, 0.1));
  centre("Certificate of Completion", 450, 36, bold);
  centre("This is to certify that", 390, 14);
  centre("has successfully completed the", 290, 14);
  page.drawText("from", { x: 180, y: 215, size: 14, font: regular, color: navy });
  page.drawText("to", { x: 415, y: 215, size: 14, font: regular, color: navy });
  centre("Authorised signature (not supplied)", 80, 10);
  return Buffer.from(await doc.save());
}

const field = (key: string, label: string, box: [number, number, number, number], extra: Record<string, unknown> = {}) =>
  fieldSchema.parse({ id: key, key, label, x: box[0], y: box[1], width: box[2], height: box[3], ...extra });

export const placeholderLayout = (): Layout => ({
  fields: [
    field("recipient_name", "Student name", [121, 220, 600, 56], { fontSize: 40, minFontSize: 14, font: "serif", bold: true, wrap: true }),
    field("programme_name", "Programme", [121, 318, 600, 30], { fontSize: 22, bold: true }),
    field("start_date", "From date", [216, 364, 185, 22], { fontSize: 14, align: "right" }),
    field("end_date", "To date", [446, 364, 185, 22], { fontSize: 14, align: "left" }),
    field("certificate_number", "Certificate number", [590, 45, 210, 18], { fontSize: 11, align: "right" }),
    field("qr_code", "QR code", [700, 450, 90, 90]),
  ],
});
