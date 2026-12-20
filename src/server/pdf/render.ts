import { APP_NAME } from "@/lib/institution";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage, degrees, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { formatDate } from "@/lib/dates";
import type { Field, Layout } from "@/lib/layout";
import { AppError } from "../errors";
import { fontFor } from "./fonts";

export class RenderError extends AppError {
  constructor(message: string) {
    super(422, "RENDER", message);
  }
}

export type RenderInput = {
  /** Single-page PDF produced by the template pipeline. */
  background: Buffer | Uint8Array;
  layout: Layout;
  values: Record<string, string>;
  verifyUrl: string;
  title: string;
  watermark?: boolean;
};

const DATE_KEYS = new Set(["start_date", "end_date", "issue_date"]);

const hex = (color: string) => {
  const n = parseInt(color.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

type Loaded = Awaited<ReturnType<typeof fontFor>>;

/**
 * pdf-lib only knows the widths of each character's default glyph. Text that shapes into anything else
 * (ligatures, contextual letter forms) or uses a complex script is drawn as outlines instead.
 */
function isPlain(f: Loaded, text: string) {
  if (!f.simple) return false;
  const { glyphs } = f.font.layout(text);
  const characters = [...text];
  return glyphs.length === characters.length && glyphs.every((g, i) => g.id === f.font.glyphForCodePoint(characters[i].codePointAt(0)!).id);
}

function measure(f: Loaded, text: string, size: number) {
  const run = f.font.layout(text);
  // pdf-lib's drawText does not kern, so ordinary text is measured with unkerned glyph widths.
  const units = isPlain(f, text) ? run.glyphs.reduce((sum, glyph) => sum + glyph.advanceWidth, 0) : run.advanceWidth;
  return (units * size) / f.font.unitsPerEm;
}

function wrapLines(f: Loaded, text: string, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(f, next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines;
}

/** Picks the largest size at which the text fits its box. Never returns an overflowing layout. */
export function fitText(f: Loaded, text: string, field: Field) {
  const smallest = field.autoFit ? Math.min(field.minFontSize, field.fontSize) : field.fontSize;
  for (let size = field.fontSize; size >= smallest - 0.001; size -= 0.5) {
    const lines = field.wrap ? wrapLines(f, text, size, field.width) : [text];
    const tooWide = lines.some((l) => measure(f, l, size) > field.width + 0.01);
    const tooTall = lines.length > 1 && lines.length * size * field.lineHeight > field.height + 0.01;
    if (!tooWide && !tooTall) return { size, lines };
  }
  throw new RenderError(`"${field.label}" does not fit its space on the certificate. Shorten the text or adjust the template.`);
}

/** Characters filled in from a placeholder are marked so they can be printed in the accent colour. */
function fillText(field: Field, values: Record<string, string>) {
  let text = "";
  const accented: boolean[] = [];
  const add = (part: string, accent: boolean) => {
    for (const ch of part.normalize("NFC").replace(/\s+/g, " ")) {
      if (ch === " " && (!text || text.endsWith(" "))) continue;
      text += ch;
      for (let i = 0; i < ch.length; i++) accented.push(accent);
    }
  };
  field.text!.split(/(\{[a-z][a-z0-9_]*\})/).forEach((part, index) => {
    if (index % 2 === 0) return add(part, false);
    const key = part.slice(1, -1);
    const value = values[key] ?? "";
    add(value && DATE_KEYS.has(key) ? formatDate(value, field.dateFormat) : value, true);
  });
  return { text: text.trimEnd(), accented };
}

async function drawField(page: PDFPage, field: Field, text: string, embed: (bytes: Buffer) => Promise<PDFFont>, accented: boolean[] = []) {
  const f = await fontFor(text, field.font, field.bold);
  if (f.missing.length) {
    throw new RenderError(`"${field.label}" contains characters the certificate font cannot print: ${[...new Set(f.missing)].join(" ")}`);
  }
  const { size, lines } = fitText(f, text, field);
  const scale = size / f.font.unitsPerEm;
  const leading = size * field.lineHeight;
  const ascent = f.font.ascent * scale;
  const glyphHeight = (f.font.ascent - f.font.descent) * scale;
  const top = field.y + (field.height - lines.length * leading) / 2;
  const color = hex(field.color);
  const accent = hex(field.accentColor ?? field.color);
  let offset = 0;

  for (let i = 0; i < lines.length; i++) {
    const width = measure(f, lines[i], size);
    const x = field.x + (field.align === "left" ? 0 : field.align === "right" ? field.width - width : (field.width - width) / 2);
    const y = page.getHeight() - (top + i * leading + (leading - glyphHeight) / 2 + ascent);

    // Split the line wherever the colour changes.
    const start = text.indexOf(lines[i], offset);
    offset = start + lines[i].length;
    let pen = x;
    for (let from = 0; from < lines[i].length;) {
      let to = from + 1;
      while (to < lines[i].length && Boolean(accented[start + to]) === Boolean(accented[start + from])) to++;
      const piece = lines[i].slice(from, to);
      const fill = accented[start + from] ? accent : color;
      from = to;
      if (isPlain(f, piece)) {
        page.drawText(piece, { x: pen, y, size, font: await embed(f.bytes), color: fill });
        pen += measure(f, piece, size);
        continue;
      }
      const run = f.font.layout(piece);
      run.glyphs.forEach((glyph, g) => {
        const pos = run.positions[g];
        const outline = glyph.path.scale(1, -1).toSVG();
        if (outline)
          page.drawSvgPath(outline, { x: pen + pos.xOffset * scale, y: y + pos.yOffset * scale, scale, color: fill, borderWidth: 0 });
        pen += pos.xAdvance * scale;
      });
    }
  }
}

function drawQr(page: PDFPage, field: Field, url: string) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" });
  const side = Math.min(field.width, field.height);
  const quiet = 2;
  const cell = side / (modules.size + quiet * 2);
  const left = field.x + (field.width - side) / 2;
  const top = page.getHeight() - field.y - (field.height - side) / 2;
  page.drawRectangle({ x: left, y: top - side, width: side, height: side, color: rgb(1, 1, 1) });
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (!modules.get(row, col)) continue;
      page.drawRectangle({
        x: left + (col + quiet) * cell,
        y: top - (row + quiet + 1) * cell,
        width: cell + 0.05,
        height: cell + 0.05,
        color: rgb(0, 0, 0),
      });
    }
  }
}

async function drawWatermark(page: PDFPage, embed: (bytes: Buffer) => Promise<PDFFont>) {
  const text = "PREVIEW - NOT A VALID CERTIFICATE";
  const font = await embed((await fontFor(text, "sans", true)).bytes);
  const { width, height } = page.getSize();
  const angle = Math.atan2(height, width);
  const size = (Math.hypot(width, height) * 0.8) / font.widthOfTextAtSize(text, 1);
  const length = font.widthOfTextAtSize(text, size);
  page.drawText(text, {
    x: width / 2 - (Math.cos(angle) * length) / 2 + (Math.sin(angle) * size) / 3,
    y: height / 2 - (Math.sin(angle) * length) / 2 - (Math.cos(angle) * size) / 3,
    size,
    font,
    color: rgb(0.8, 0.1, 0.1),
    opacity: 0.35,
    rotate: degrees((angle * 180) / Math.PI),
  });
}

export async function renderCertificate(input: RenderInput): Promise<Buffer> {
  const source = await PDFDocument.load(input.background);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [background] = await doc.embedPdf(source, [0]);
  const page = doc.addPage([background.width, background.height]);
  page.drawPage(background);

  const fonts = new Map<Buffer, Promise<PDFFont>>();
  const embed = (bytes: Buffer) => {
    let font = fonts.get(bytes);
    // Whole fonts are embedded: pdf-lib's subsetter silently drops glyphs from these fonts.
    if (!font) fonts.set(bytes, (font = doc.embedFont(bytes, { subset: false })));
    return font;
  };

  for (const field of input.layout.fields) {
    if (field.key === "qr_code") {
      drawQr(page, field, input.verifyUrl);
      continue;
    }
    if (field.text !== undefined) {
      const filled = fillText(field, input.values);
      if (filled.text) await drawField(page, field, filled.text, embed, filled.accented);
      continue;
    }
    let text = (input.values[field.key] ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (DATE_KEYS.has(field.key)) text = formatDate(text, field.dateFormat);
    await drawField(page, field, text, embed);
  }
  if (input.watermark) await drawWatermark(page, embed);

  doc.setTitle(input.title);
  doc.setProducer(APP_NAME);
  return Buffer.from(await doc.save());
}
