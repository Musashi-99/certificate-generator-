import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { zipSync } from "fflate";
import { afterAll, describe, expect, it } from "vitest";
import type { Actor } from "@/server/authz";
import { db } from "@/server/db";
import { readPackage } from "@/server/pdf/package";
import { pdfText } from "@/server/pdf/raster";
import { activateTemplate, previewTemplate, uploadTemplate } from "@/server/services/templates";
import { storage } from "@/server/storage";

const ROOT = "template/IEDC_Certificate_System";
const admin: Actor = { id: "package-test", name: "Admin", email: "", role: "SUPER_ADMIN", labs: [] };

async function supplied() {
  const entries = await readdir(ROOT, { recursive: true, withFileTypes: true });
  return Promise.all(
    entries
      .filter((e) => e.isFile())
      .map(async (e) => {
        const file = path.join(e.parentPath, e.name);
        return { path: path.relative("template", file).replace(/\\/g, "/"), buffer: await readFile(file) };
      }),
  );
}

afterAll(() => db.$disconnect());

describe("template packages", () => {
  it("finds the template and its files in a folder or a ZIP", async () => {
    const folder = readPackage(await supplied());
    expect(folder.fileName).toMatch(/template\/certificate_template\.html$/);
    expect(folder.assets.map((a) => a.name).sort()).toEqual([
      "certificate_background.png",
      "fonts/great-vibes-latin-400-normal.woff2",
      "fonts/open-sans-latin-400-normal.woff2",
      "fonts/open-sans-latin-600-normal.woff2",
      "fonts/open-sans-latin-700-normal.woff2",
    ]);
    const zip = zipSync(Object.fromEntries((await supplied()).map((f) => [f.path, new Uint8Array(f.buffer)])));
    const unzipped = readPackage([{ path: "pack.zip", buffer: Buffer.from(zip) }]);
    expect(unzipped.fileName).toBe(folder.fileName);
    expect(unzipped.assets).toHaveLength(5);
  });

  it("refuses archives without a template, broken ones and bombs", () => {
    const pack = (files: Record<string, Uint8Array>) => [{ path: "a.zip", buffer: Buffer.from(zipSync(files)) }];
    expect(() => readPackage(pack({ "notes.txt": new Uint8Array([1]) }))).toThrow(/No certificate template/);
    expect(() => readPackage([{ path: "a.zip", buffer: Buffer.from([0x50, 0x4b, 3, 4, 0, 0]) }])).toThrow();
    expect(() => readPackage(pack({ "big.png": new Uint8Array(11 * 1024 * 1024) }))).toThrow(/too large/);
  });

  it("turns {{ placeholders }} into fields and can be activated and previewed", async () => {
    const lab = await db.lab.create({ data: { code: "PKG", name: "Package Lab" } });
    const { buffer, assets } = readPackage(await supplied());
    const template = await uploadTemplate(admin, { labId: lab.id, name: "Supplied", buffer, assets });
    const { fields } = template.layout as { fields: { key: string; text?: string; width: number; font: string }[] };
    expect(fields.map((f) => f.key).sort()).toEqual(["certificate_number", "recipient_name", "text_3"]);
    expect(fields.find((f) => f.key === "recipient_name")).toMatchObject({ font: "script", width: 285 });
    // The size declared by the template's @page rule, not the A4 default.
    expect(template).toMatchObject({ pageWidth: expect.closeTo(720, 0), pageHeight: expect.closeTo(507, 0) });
    expect(fields.find((f) => f.text)?.text).toContain("Of {branch}, for the successful completion of the {season} Internship");
    const artwork = await pdfText(await storage().get(template.backgroundKey));
    expect(artwork).not.toContain("{{");
    expect(artwork).toContain("demonstrated sincerity");
    await activateTemplate(admin, template.id, true);
    const preview = await previewTemplate(admin, template.id, undefined, { branch: "CSE", season: "Summer" });
    expect(await pdfText(preview)).toContain("Summer Internship");
  });
});
