import { unzipSync } from "fflate";
import { env } from "@/lib/env";
import { AppError, badRequest } from "../errors";
import { ASSET_TYPES, type Asset } from "./html";
import { detectType } from "./template-source";

export type PackageFile = { path: string; buffer: Buffer };

const MAX_ENTRIES = 500;
const TEMPLATE_FILE = /\.(html?|pdf|png|jpe?g|svg|css|woff2?|ttf|otf)$/i;

export const isZip = (buffer: Buffer) => buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));

const tooLarge = () => new AppError(413, "TOO_LARGE", "The files are too large once unpacked");

const cleanPath = (path: string) =>
  path
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");

const hidden = (path: string) => path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX");

/** Entry sizes are checked before anything is inflated, so a small archive cannot exhaust memory. */
function unzip(buffer: Buffer): PackageFile[] {
  let total = 0;
  let count = 0;
  try {
    const entries = unzipSync(buffer, {
      filter: (file) => {
        if (!TEMPLATE_FILE.test(file.name) || hidden(cleanPath(file.name))) return false;
        total += file.originalSize;
        if (++count > MAX_ENTRIES || file.originalSize > env.maxUploadBytes || total > env.maxUploadBytes * 5) throw tooLarge();
        return true;
      },
    });
    return Object.entries(entries).map(([path, data]) => ({ path, buffer: Buffer.from(data) }));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw badRequest("This ZIP file could not be read. Password-protected archives are not supported.");
  }
}

const withoutScripts = (file: PackageFile) => file.buffer.toString("utf8").replace(/<script\b[\s\S]*?<\/script\s*>/gi, "");

/** Higher is more likely to be the certificate template. */
function score(file: PackageFile) {
  const type = detectType(file.buffer);
  if (!type) return -Infinity;
  const path = file.path.toLowerCase();
  let points = { html: 40, pdf: 30, svg: 20, png: 10, jpg: 10 }[type];
  if (type === "html" && /\{\{\s*[\w .-]+\s*\}\}|\bdata-field\s*=/.test(withoutScripts(file))) points += 100;
  const name = path.split("/").at(-1)!;
  if (/template/.test(name)) points += 15;
  if (/certificate/.test(name)) points += 5;
  if (/standalone/.test(name)) points -= 2;
  if (/(^|\/)(editor[^/]*|source|sources|samples?|docs?)\//.test(path) || /original|sample/.test(name)) points -= 30;
  return points;
}

/** Files under the template's folder that the HTML, or a stylesheet it uses, mentions by name. */
function referencedAssets(main: PackageFile, files: PackageFile[]): Asset[] {
  const folder = main.path.slice(0, main.path.lastIndexOf("/") + 1);
  let candidates = files
    .filter((f) => f !== main && f.path.startsWith(folder) && ASSET_TYPES[f.path.split(".").pop()!.toLowerCase()])
    .map((f) => ({ name: f.path.slice(folder.length), buffer: f.buffer }));
  const texts = [main.buffer.toString("utf8")];
  const used: Asset[] = [];
  for (let i = 0; i < texts.length; i++) {
    const found = candidates.filter((a) => {
      const base = a.name.split("/").at(-1)!;
      return texts[i].includes(base) || texts[i].includes(encodeURI(base));
    });
    candidates = candidates.filter((a) => !found.includes(a));
    used.push(...found);
    texts.push(...found.filter((a) => /\.(css|svg)$/i.test(a.name)).map((a) => a.buffer.toString("utf8")));
  }
  return used;
}

/**
 * Accepts whatever the administrator has (a ZIP, a folder, or a selection of files) and picks out
 * the template and the files it needs. Everything else is ignored.
 */
export function readPackage(uploaded: PackageFile[]) {
  const files = uploaded
    .flatMap((f) => (isZip(f.buffer) ? unzip(f.buffer) : [f]))
    .map((f) => ({ path: cleanPath(f.path), buffer: f.buffer }))
    .filter((f) => f.buffer.length && !hidden(f.path));
  const ranked = files
    .map((file) => ({ file, points: score(file) }))
    .filter((r) => r.points > -Infinity)
    .sort((a, b) => b.points - a.points || b.file.buffer.length - a.file.buffer.length || a.file.path.localeCompare(b.file.path));
  const main = ranked[0]?.file;
  if (!main) throw badRequest("No certificate template was found. Include a PDF, PNG, JPG, SVG or HTML file.");
  const assets = detectType(main.buffer) === "html" ? referencedAssets(main, files) : [];
  const size = assets.reduce((sum, a) => sum + a.buffer.length, main.buffer.length);
  if (main.buffer.length > env.maxUploadBytes || size > env.maxUploadBytes * 2) throw tooLarge();
  return { buffer: main.buffer, fileName: main.path, assets };
}
