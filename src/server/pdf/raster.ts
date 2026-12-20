import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";

const assets = (dir: string) => path.join(process.cwd(), "node_modules", "pdfjs-dist", dir).replace(/\\/g, "/") + "/";

async function open(pdf: Buffer | Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjs.getDocument({
    data: new Uint8Array(pdf),
    standardFontDataUrl: assets("standard_fonts"),
    cMapUrl: assets("cmaps"),
    cMapPacked: true,
    wasmUrl: assets("wasm"),
    verbosity: 0,
  });
}

/** Renders page 1 of a PDF to PNG, for previews and editor backgrounds. */
export async function pdfToPng(pdf: Buffer | Uint8Array, scale = 1.5): Promise<Buffer> {
  const task = await open(pdf);
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext("2d");
    await page.render({ canvas: canvas as never, canvasContext: context as never, viewport }).promise;
    return canvas.toBuffer("image/png");
  } finally {
    await task.destroy();
  }
}

export async function pdfText(pdf: Buffer | Uint8Array): Promise<string> {
  const task = await open(pdf);
  try {
    const page = await (await task.promise).getPage(1);
    const content = await page.getTextContent();
    return content.items.map((i) => ("str" in i ? i.str : "")).join(" ");
  } finally {
    await task.destroy();
  }
}
