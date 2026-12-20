import { chromium } from "playwright-core";
import { type Field, fieldSchema, FONT_FAMILIES } from "@/lib/layout";
import { AppError, badRequest } from "../errors";
import { log } from "../log";

export type Asset = { name: string; buffer: Buffer };

export const ASSET_TYPES: Record<string, string> = {
  css: "text/css",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
};

const ORIGIN = "http://template.invalid/";
const CSP = "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:";
const PX_TO_PT = 0.75;
// The content policy would drop these silently; saying so is kinder than printing blank artwork.
const REMOTE = /(?:\bsrc\s*=\s*["']?|url\(\s*["']?|@import\s+["']|<link\b[^>]*\bhref\s*=\s*["']?)\s*(?:https?:)?\/\//i;

export function assertAssets(assets: Asset[]) {
  if (assets.length > 20) throw badRequest("A template can have at most 20 asset files");
  for (const { name } of assets) {
    const extension = name.split(".").pop()!.toLowerCase();
    // Sub-folders are allowed; every part must start with a letter, digit or underscore, so ".." cannot occur.
    if (name.length > 200 || !name.split("/").every((part) => /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/.test(part)) || !ASSET_TYPES[extension]) {
      throw badRequest(`Asset "${name}" is not allowed. Use CSS, images or fonts with simple file names.`);
    }
  }
}

const POINTS: Record<string, number> = { px: PX_TO_PT, pt: 1, mm: 72 / 25.4, cm: 72 / 2.54, in: 72 };

/**
 * Page size in points from <meta name="certificate-size" content="842x595">, else from a CSS
 * `@page { size: 960px 675px }` rule, else A4 landscape.
 */
function pageSize(html: string, styles: string[]) {
  const meta = /<meta\s+name=["']certificate-size["']\s+content=["']\s*(\d{3,4})\s*x\s*(\d{3,4})\s*["']/i.exec(html);
  const css = /@page[^{}]*\{[^}]*?\bsize\s*:\s*([\d.]+)(px|pt|mm|cm|in)\s+([\d.]+)(px|pt|mm|cm|in)/i.exec([html, ...styles].join("\n"));
  const points = (value: string, unit: string) => Math.round(Number(value) * POINTS[unit.toLowerCase()] * 100) / 100;
  const [width, height] = meta ? [Number(meta[1]), Number(meta[2])] : css ? [points(css[1], css[2]), points(css[3], css[4])] : [842, 595];
  if (Math.min(width, height) < 200 || Math.max(width, height) > 2000) {
    throw badRequest("The page size must be between 200 and 2000 points");
  }
  return { width, height };
}

const hexColour = (css: string) => {
  const parts = css.match(/\d+/g)?.slice(0, 3);
  return parts?.length === 3 ? `#${parts.map((p) => Number(p).toString(16).padStart(2, "0")).join("")}` : "#102653";
};

/**
 * Marks up `{{ placeholder }}` templates with data-field attributes, so they need no preparation.
 * Runs inside the page: it must not use anything from this module.
 */
function markPlaceholders() {
  const aliases: Record<string, string> = {
    name: "recipient_name",
    student_name: "recipient_name",
    full_name: "recipient_name",
    participant_name: "recipient_name",
    cert_id: "certificate_number",
    cert_no: "certificate_number",
    certificate_id: "certificate_number",
    certificate_no: "certificate_number",
    programme: "programme_name",
    program: "programme_name",
    program_name: "programme_name",
    from_date: "start_date",
    to_date: "end_date",
    date: "issue_date",
    qr: "qr_code",
  };
  const token = /\{\{\s*([A-Za-z][\w .-]{0,38}?)\s*\}\}/g;
  const keyOf = (raw: string) => {
    const key = raw.toLowerCase().replace(/[ .-]+/g, "_");
    return aliases[key] ?? key;
  };

  const owners = new Set<HTMLElement>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    let element = node.parentElement;
    if (!element || element.closest("script,style,[data-field]") || !node.textContent?.includes("{")) continue;
    while (element !== document.body && getComputedStyle(element).display.startsWith("inline")) element = element.parentElement!;
    if ((element.textContent ?? "").match(token) && !element.querySelector("[data-field]")) owners.add(element);
  }

  for (const element of owners) {
    const content = (element.textContent ?? "").replace(/\s+/g, " ").trim();
    const keys = [...content.matchAll(token)].map((m) => keyOf(m[1]));
    const alone = content.replace(token, "").trim() === "" && keys.length === 1;
    // The certificate number is issued by the system, so it replaces any prefix printed around it.
    const single = alone ? keys[0] : keys.includes("certificate_number") ? "certificate_number" : null;
    const style = getComputedStyle(element);

    // A box that shrinks to its placeholder is too narrow for real values: use the wrapper around it.
    let box = element;
    while (
      box.parentElement &&
      box.parentElement !== document.body &&
      box.parentElement.textContent?.trim() === element.textContent?.trim() &&
      box.parentElement.clientHeight < document.documentElement.clientHeight * 0.5
    ) {
      box = box.parentElement;
    }

    const target = box.dataset;
    target.field = single ?? `text_${[...owners].indexOf(element) + 1}`;
    if (!single) {
      target.text = content.replace(token, (_, raw: string) => `{${keyOf(raw)}}`);
      target.label = "Wording";
      const accent = [...element.querySelectorAll<HTMLElement>("*")].find((child) => child.textContent?.match(token));
      if (accent) target.accent = getComputedStyle(accent).color;
    }
    // Typography comes from the element that holds the text, position from the box.
    target.fontSize = style.fontSize;
    target.fontWeight = style.fontWeight;
    target.textColor = style.color;
    target.fontFamily = style.fontFamily;
    target.lineHeight = String(parseFloat(style.lineHeight) / parseFloat(style.fontSize) || 1.2);
    if (box !== element) {
      const inner = element.getBoundingClientRect();
      const outer = box.getBoundingClientRect();
      const centred = Math.abs(inner.x + inner.width / 2 - (outer.x + outer.width / 2)) < 2;
      target.textAlign = centred ? "center" : inner.x > outer.x + 2 ? "right" : "left";
    }
  }
}

/**
 * Turns an HTML template into static artwork plus dynamic fields. Elements marked data-field are
 * measured and then hidden, so the certificate renderer draws the real values in their place.
 * Scripts are disabled and nothing outside the uploaded files can be loaded.
 */
export async function renderHtmlTemplate(source: Buffer, assets: Asset[]) {
  assertAssets(assets);
  const html = source.toString("utf8");
  const styles = assets.filter((a) => /\.(css|svg)$/i.test(a.name)).map((a) => a.buffer.toString("utf8"));
  const size = pageSize(html, styles);
  if ([html, ...styles].some((text) => REMOTE.test(text))) {
    throw badRequest("The template loads files from the internet. Upload them as assets instead.");
  }
  const viewport = { width: Math.round(size.width / PX_TO_PT), height: Math.round(size.height / PX_TO_PT) };
  const files = new Map(assets.map((a) => [a.name, a.buffer]));

  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND"] }).catch((error) => {
    log("error", "html_renderer_unavailable", { error: (error as Error).message });
    throw new AppError(503, "UNAVAILABLE", "HTML templates need the Chromium renderer, which is not installed on this server");
  });
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: "block", viewport });
    context.setDefaultTimeout(20_000);
    const missing = new Set<string>();
    await context.route("**/*", (request) => {
      const url = request.request().url();
      if (url === ORIGIN) {
        return request.fulfill({ body: html, contentType: "text/html; charset=utf-8", headers: { "content-security-policy": CSP } });
      }
      const name = url.startsWith(ORIGIN) ? decodeURIComponent(url.slice(ORIGIN.length).split(/[?#]/)[0]) : "";
      const file = files.get(name);
      if (file) return request.fulfill({ body: file, contentType: ASSET_TYPES[name.split(".").pop()!.toLowerCase()] });
      if (name !== "favicon.ico") missing.add(name || url);
      return request.abort();
    });
    const page = await context.newPage();
    await page.emulateMedia({ media: "screen" });
    await page.goto(ORIGIN, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => null));
    if (missing.size) {
      throw badRequest(`The template refers to files that were not uploaded: ${[...missing].slice(0, 5).join(", ")}`);
    }

    await page.evaluate(markPlaceholders);
    const found = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-field]")].map((element) => {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const result = {
          data: { ...element.dataset },
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          fontSize: parseFloat(element.dataset.fontSize ?? style.fontSize),
          bold: Number(element.dataset.fontWeight ?? style.fontWeight) >= 600,
          color: element.dataset.textColor ?? style.color,
          align: element.dataset.textAlign ?? style.textAlign,
          family: (element.dataset.fontFamily ?? style.fontFamily).toLowerCase(),
        };
        element.style.visibility = "hidden";
        return result;
      }),
    );

    const fields: Field[] = found.map((f, index) => {
      const key = f.data.field ?? "";
      const family =
        FONT_FAMILIES.find((name) => name === f.data.font) ??
        (/cursive|script|vibes/.test(f.family)
          ? "script"
          : /open ?sans/.test(f.family)
            ? "open-sans"
            : /(^|[\s,"])serif/.test(f.family)
              ? "serif"
              : "sans");
      const round = (px: number) => Math.round(px * PX_TO_PT * 10) / 10;
      const fontSize = Math.min(200, Math.max(4, round(f.fontSize)));
      const parsed = fieldSchema.safeParse({
        id: `${key}-${index}`,
        key,
        label: f.data.label || key.replace(/_/g, " ") || "Field",
        x: Math.max(0, round(f.x)),
        y: Math.max(0, round(f.y)),
        width: round(f.width),
        // Rounding must not cost a wrapped paragraph its last line.
        height: round(f.height) + (f.data.text !== undefined ? 1 : 0),
        lineHeight: f.data.lineHeight ? Math.min(3, Math.max(0.8, Math.round(Number(f.data.lineHeight) * 1000) / 1000)) : undefined,
        accentColor: f.data.accent ? hexColour(f.data.accent) : undefined,
        font: family,
        bold: f.bold,
        fontSize,
        minFontSize: Math.min(8, fontSize),
        color: hexColour(f.color),
        align: f.align === "center" ? "center" : f.align === "right" || f.align === "end" ? "right" : "left",
        wrap: f.data.wrap !== undefined || f.data.text !== undefined,
        required: f.data.required !== undefined,
        dateFormat: f.data.dateFormat,
        text: f.data.text,
      });
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw badRequest(`Field "${key}": ${issue.path.join(".")} ${issue.message}. Give the element a width and height.`);
      }
      return parsed.data;
    });

    const pdf = await page.pdf({
      width: `${size.width / 72}in`,
      height: `${size.height / 72}in`,
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    return { pdf, fields };
  } finally {
    await browser.close();
  }
}
