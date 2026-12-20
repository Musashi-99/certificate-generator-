import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { badRequest } from "../errors";

export type SourceType = "pdf" | "png" | "jpg" | "svg" | "html";

export function detectType(buffer: Buffer): SourceType | null {
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  const head = buffer
    .subarray(0, 1000)
    .toString("utf8")
    .replace(/^\uFEFF/, "");
  if (/^\s*(<\?xml[\s\S]*?\?>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return "svg";
  if (/^\s*(<!--[\s\S]*?-->\s*)*(<!doctype html|<html[\s>])/i.test(head)) return "html";
  return null;
}

/** SVG can reference files and URLs. Only self-contained documents are accepted. */
export function assertSafeSvg(svg: string) {
  const reject = () => {
    throw badRequest("This SVG contains scripts or external references and cannot be used");
  };
  if (/<!DOCTYPE|<!ENTITY|<script|<foreignObject|<\?xml-stylesheet|@import|xinclude|<\w+:include/i.test(svg)) reject();
  const local = /^\s*(#|data:image\/(png|jpe?g);base64,)/i;
  for (const m of svg.matchAll(/(?:href|src)\s*=\s*(["'])([\s\S]*?)\1/gi)) if (!local.test(m[2])) reject();
  for (const m of svg.matchAll(/url\(\s*(["']?)([\s\S]*?)\1\s*\)/gi)) if (!local.test(m[2])) reject();
  // Character references could hide a URL from the checks above.
  if (/(href|src)\s*=\s*["'][^"']*&|url\([^)]*[&\\]/i.test(svg)) reject();
}

const MIN_PT = 200;
const MAX_PT = 2000;

async function imageToPdf(png: Buffer, width: number, height: number) {
  const pageWidth = width >= height ? 842 : 595;
  const pageHeight = Math.round(((pageWidth * height) / width) * 100) / 100;
  if (pageHeight < MIN_PT || pageHeight > MAX_PT) throw badRequest("The image proportions are not suitable for a certificate page");
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(png);
  doc.addPage([pageWidth, pageHeight]).drawImage(image, { x: 0, y: 0, width: pageWidth, height: pageHeight });
  return { background: Buffer.from(await doc.save()), width: pageWidth, height: pageHeight };
}

/** Turns an uploaded template into a clean one-page PDF. Artwork is not recoloured or redrawn. */
export async function toBackground(buffer: Buffer) {
  const type = detectType(buffer);
  if (!type) throw badRequest("Upload a PDF, PNG, JPG, SVG or HTML file");

  if (type === "pdf") {
    let source: PDFDocument;
    try {
      source = await PDFDocument.load(buffer);
    } catch {
      throw badRequest("This PDF could not be read. Password-protected PDFs are not supported.");
    }
    if (source.getPageCount() !== 1) throw badRequest("A certificate template PDF must have exactly one page");
    const original = source.getPage(0);
    if (original.getRotation().angle % 360 !== 0) throw badRequest("Rotated PDF pages are not supported. Export the page upright.");
    if (!original.node.Contents()) throw badRequest("This PDF page is blank");
    // Embedding copies only the page's drawing content; scripts, forms and annotations are left behind.
    const doc = await PDFDocument.create();
    const crop = original.getCropBox();
    const embedded = await doc.embedPage(original, {
      left: crop.x,
      bottom: crop.y,
      right: crop.x + crop.width,
      top: crop.y + crop.height,
    });
    const { width, height } = embedded;
    if (Math.min(width, height) < MIN_PT || Math.max(width, height) > MAX_PT) {
      throw badRequest("The page size must be between 200 and 2000 points");
    }
    doc.addPage([width, height]).drawPage(embedded);
    return { type, background: Buffer.from(await doc.save()), width, height };
  }

  if (type === "svg") assertSafeSvg(buffer.toString("utf8"));
  try {
    const options = { limitInputPixels: 40_000_000 };
    let pipeline = sharp(buffer, options);
    if (type === "svg") {
      const meta = await pipeline.metadata();
      const density = Math.min(600, Math.max(72, (72 * 2480) / Math.max(meta.width || 842, meta.height || 595)));
      pipeline = sharp(buffer, { ...options, density });
    }
    const { data, info } = await pipeline.rotate().png().toBuffer({ resolveWithObject: true });
    return { type, ...(await imageToPdf(data, info.width, info.height)) };
  } catch (error) {
    if ((error as { status?: number }).status) throw error;
    throw badRequest("The image could not be processed. It may be damaged or too large.");
  }
}
