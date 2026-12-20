import { readFile } from "node:fs/promises";
import path from "node:path";
import * as fontkit from "fontkit";
import subsetFont from "subset-font";

export type Family = "sans" | "serif" | "script" | "open-sans";

const FILES = {
  sans: ["noto-sans", "NotoSans"],
  serif: ["noto-serif", "NotoSerif"],
  script: ["great-vibes", "GreatVibes"],
  "open-sans": ["open-sans", "OpenSans"],
  bengali: ["noto-sans-bengali", "NotoSansBengali"],
  devanagari: ["noto-sans-devanagari", "NotoSansDevanagari"],
} as const;

const cache = new Map<string, Promise<{ bytes: Buffer; font: fontkit.Font }>>();

function load(kind: keyof typeof FILES, bold: boolean) {
  const [pkg, name] = FILES[kind];
  const weight = !bold || kind === "script" ? "400Regular" : kind === "open-sans" ? "600SemiBold" : "700Bold";
  const file = path.join(process.cwd(), "node_modules", "@expo-google-fonts", pkg, weight, `${name}_${weight}.ttf`);
  let entry = cache.get(file);
  if (!entry) {
    entry = readFile(file).then((bytes) => ({ bytes, font: fontkit.create(bytes) as fontkit.Font }));
    cache.set(file, entry);
  }
  return entry;
}

const trimmed = new Map<Buffer, Promise<Buffer>>();

/** The same font reduced (with HarfBuzz) to the characters ordinary text can use, for small PDFs. */
function embeddable(bytes: Buffer) {
  let entry = trimmed.get(bytes);
  if (!entry) {
    const ranges = [
      [0x20, 0x24f],
      [0x370, 0x52f],
      [0x1e00, 0x1eff],
      [0x2000, 0x206f],
      [0x20a0, 0x20cf],
    ];
    const characters = ranges
      .map(([from, to]) => String.fromCodePoint(...Array.from({ length: to - from + 1 }, (_, i) => from + i)))
      .join("");
    entry = subsetFont(bytes, characters, { targetFormat: "truetype" });
    trimmed.set(bytes, entry);
  }
  return entry;
}

// Scripts pdf-lib can draw as ordinary text. Everything else is drawn as shaped glyph outlines.
const SIMPLE_SCRIPT = /^[\u0020-\u024F\u0370-\u052F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20CF]*$/;

export async function fontFor(text: string, family: Family, bold: boolean) {
  const kind = /[\u0980-\u09FF]/.test(text) ? "bengali" : /[\u0900-\u097F]/.test(text) ? "devanagari" : family;
  const { bytes, font } = await load(kind, bold);
  const missing = [...text].filter((ch) => !/[\s\u200C\u200D]/.test(ch) && !font.hasGlyphForCodePoint(ch.codePointAt(0)!));
  const simple = SIMPLE_SCRIPT.test(text);
  return { bytes: simple ? await embeddable(bytes) : bytes, font, simple, missing };
}
