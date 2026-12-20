import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import ExcelJS from "exceljs";
import jsQR from "jsqr";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as issueRoute } from "@/app/api/certificates/route";
import { POST as inviteRoute } from "@/app/api/users/route";
import { actorForToken, login, sha256 } from "@/server/auth";
import { fieldSchema } from "@/lib/layout";
import type { Actor } from "@/server/authz";
import { db } from "@/server/db";
import { placeholderArtwork, placeholderLayout } from "@/server/dev/placeholder";
import { pdfText, pdfToPng } from "@/server/pdf/raster";
import { renderCertificate } from "@/server/pdf/render";
import { queue, BATCH_QUEUE, EMAIL_QUEUE } from "@/server/queue";
import { redis } from "@/server/redis";
import {
  batchReport,
  batchPrintPdf,
  batchZip,
  emailBatch,
  confirmBatch,
  createBatch,
  getBatch,
  processRow,
  retryFailed,
  validateBatch,
} from "@/server/services/batches";
import {
  downloadCertificate,
  getCertificate,
  issueCertificate,
  listCertificates,
  previewCertificate,
  revokeCertificate,
} from "@/server/services/certificates";
import { deliverEmail, queueCertificateEmail } from "@/server/services/email";
import {
  activateTemplate,
  copyTemplate,
  deactivateTemplate,
  listTemplates,
  saveDraft,
  setTemplateOptions,
  uploadTemplate,
} from "@/server/services/templates";
import { actorForUser, inviteUser, updateUser } from "@/server/services/users";
import { verifyCertificate } from "@/server/services/verification";
import { storage } from "@/server/storage";

const admin: Actor = { id: "admin", name: "Admin", email: "a@example.test", role: "SUPER_ADMIN", labs: [] };
let professor: Actor;
let outsider: Actor;
const ids = { iedc: "", sec: "", summer: "", winter: "", template: "", otherTemplate: "" };

async function person(email: string, labId: string, canRevoke = false) {
  const user = await db.user.create({
    data: { email, name: email.split("@")[0], role: "PROFESSOR", status: "ACTIVE", labs: { create: { labId, canRevoke } } },
  });
  return (await actorForUser(user.id))!;
}

const input = (over: Record<string, unknown> = {}) => ({
  labId: ids.iedc,
  templateId: ids.template,
  programmeId: ids.summer,
  studentName: "Asha Verma",
  studentEmail: "asha@example.test",
  startDate: "2026-05-18",
  endDate: "2026-07-31",
  ...over,
});

const issue = (over: Record<string, unknown> = {}, actor = professor) =>
  issueCertificate(actor, input(over), { idempotencyKey: crypto.randomUUID() });

async function fileOf(id: string) {
  const c = await db.certificate.findUniqueOrThrow({ where: { id } });
  return { c, pdf: await storage().get(c.fileKey!) };
}

async function decodeQr(pdf: Buffer) {
  const image = await loadImage(await pdfToPng(pdf, 2));
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
  return jsQR(data as unknown as Uint8ClampedArray, width, height)?.data;
}

beforeAll(async () => {
  const iedc = await db.lab.create({ data: { code: "IEDC", name: "IEDC Lab" } });
  const sec = await db.lab.create({ data: { code: "SEC", name: "Second Lab" } });
  ids.iedc = iedc.id;
  ids.sec = sec.id;
  ids.summer = (await db.programme.create({ data: { labId: iedc.id, name: "Summer Internship" } })).id;
  ids.winter = (await db.programme.create({ data: { labId: iedc.id, name: "Winter Internship" } })).id;
  await db.programme.create({ data: { labId: sec.id, name: "Summer Internship" } });
  professor = await person("prof@example.test", iedc.id);
  outsider = await person("second@example.test", sec.id);

  const template = await uploadTemplate(admin, { labId: iedc.id, name: "Internship", buffer: await placeholderArtwork() });
  await saveDraft(admin, template.id, { layout: placeholderLayout() });
  await activateTemplate(admin, template.id, true);
  ids.template = template.id;
  const other = await uploadTemplate(admin, { labId: sec.id, name: "Second", buffer: await placeholderArtwork() });
  ids.otherTemplate = other.id;
});

afterAll(async () => {
  await Promise.all([queue(BATCH_QUEUE).close(), queue(EMAIL_QUEUE).close()]);
  redis().disconnect();
  await db.$disconnect();
});

describe("templates", () => {
  it("accepts PNG, JPG and safe SVG and keeps proportions", async () => {
    const base = sharp({ create: { width: 1684, height: 1190, channels: 3, background: "#ffffff" } });
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="842" height="595"><rect width="842" height="595" fill="#fff"/></svg>',
    );
    for (const buffer of [await base.clone().png().toBuffer(), await base.clone().jpeg().toBuffer(), svg]) {
      const t = await uploadTemplate(admin, { labId: ids.iedc, name: "Image", buffer });
      expect(t.pageWidth).toBe(842);
      expect(Math.abs(t.pageHeight - 595)).toBeLessThan(1);
      expect(t.status).toBe("DRAFT");
    }
  });

  it("rejects unsupported, multi-page and unsafe files", async () => {
    const two = await PDFDocument.create();
    two.addPage();
    two.addPage();
    const empty = await PDFDocument.create();
    empty.addPage([842, 595]);
    for (const buffer of [
      Buffer.from("hello"),
      Buffer.from(await two.save()),
      Buffer.from(await empty.save()),
      Buffer.from("<svg><script/></svg>"),
    ]) {
      await expect(uploadTemplate(admin, { labId: ids.iedc, name: "Bad", buffer })).rejects.toMatchObject({ status: 400 });
    }
  });

  it("needs institution approval, and activated versions are immutable", async () => {
    await expect(activateTemplate(admin, ids.otherTemplate, false)).rejects.toThrow(/approved/);
    await expect(activateTemplate(admin, ids.otherTemplate, true)).rejects.toThrow(/recipient_name/);
    await expect(saveDraft(admin, ids.template, { layout: placeholderLayout() })).rejects.toMatchObject({ status: 409 });
    await expect(saveDraft(professor, ids.template, { layout: placeholderLayout() })).rejects.toMatchObject({ status: 403 });
  });

  it("versions keep earlier certificates unchanged", async () => {
    const before = await issue({ studentName: "Snapshot Student" });
    const v2 = await copyTemplate(admin, ids.template, false);
    const layout = placeholderLayout();
    layout.fields[0].y = 100;
    await saveDraft(admin, v2.id, { layout });
    await activateTemplate(admin, v2.id, true);
    const old = await db.certificate.findUniqueOrThrow({ where: { id: before.id } });
    expect((old.layoutSnapshot as { fields: { y: number }[] }).fields[0].y).toBe(220);
    expect(old.templateVersion).toBe(1);
    await expect(issue()).rejects.toThrow(/not active/);
    ids.template = v2.id;
    await expect(issue()).resolves.toMatchObject({ templateVersion: 2 });
  });
});

describe("single issuance", () => {
  it("previews without creating a record", async () => {
    const count = await db.certificate.count();
    const png = await previewCertificate(professor, input());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(await db.certificate.count()).toBe(count);
  });

  it("issues a PDF with the right content, page size, QR and digest", async () => {
    const issued = await issue({ programmeId: ids.winter, startDate: "01/12/2026", endDate: "2027-01-15" });
    expect(issued.status).toBe("ISSUED");
    const { c, pdf } = await fileOf(issued.id);
    expect(c.sha256).toBe(sha256(pdf));
    const text = await pdfText(pdf);
    for (const expected of ["Asha Verma", "Winter Internship", "01 December 2026", "15 January 2027", c.certificateNumber]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain("PREVIEW");
    const page = (await PDFDocument.load(pdf)).getPage(0);
    expect(page.getSize()).toEqual({ width: 842, height: 595 });
    expect(await decodeQr(pdf)).toBe(`https://certificates.example.test/verify/${c.certificateNumber}`);
  });

  it("fits long and non-Latin names, and refuses unprintable ones", async () => {
    for (const studentName of [
      "Venkata Satyanarayana Subrahmanyam Chattopadhyay Bhattacharya Mukhopadhyay",
      "José Álvarez-Ñuñez",
      "অনির্বাণ চট্টোপাধ্যায়",
      "प्रियंका श्रीवास्तव",
    ]) {
      const { pdf } = await fileOf((await issue({ studentName })).id);
      expect(pdf.length).toBeGreaterThan(1000);
    }
    await expect(issue({ studentName: "王小明" })).rejects.toThrow(/cannot print/);
    expect(
      await verifyCertificate((await db.certificate.findFirstOrThrow({ where: { studentName: "王小明" } })).certificateNumber),
    ).toEqual({ result: "NOT_VALID" });
  });

  // Text extraction can succeed while glyphs are invisible, so compare printed ink with a reference.
  it("actually prints every glyph", async () => {
    const studentName = "Sphinx Of Black Quartz Judge My Vow";
    const blank = await PDFDocument.create();
    blank.addPage([842, 595]).drawRectangle({ width: 1, height: 1, opacity: 0 });
    const box = placeholderLayout().fields[0];
    const pdf = await renderCertificate({
      background: await blank.save(),
      layout: { fields: [box] },
      values: { recipient_name: studentName },
      verifyUrl: "https://certificates.example.test/verify/x",
      title: "ink",
    });
    const ink = (data: Uint8ClampedArray) => {
      let total = 0;
      for (let i = 0; i < data.length; i += 4) total += (255 - data[i]) / 255;
      return total;
    };
    const image = await loadImage(await pdfToPng(pdf, 2));
    const canvas = createCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const printed = ink(context.getImageData(box.x * 2, box.y * 2, box.width * 2, box.height * 2).data);

    GlobalFonts.registerFromPath("node_modules/@expo-google-fonts/noto-serif/700Bold/NotoSerif_700Bold.ttf", "RefSerif");
    const reference = createCanvas(box.width * 2, box.height * 2);
    const draw = reference.getContext("2d");
    draw.fillStyle = "#ffffff";
    draw.fillRect(0, 0, reference.width, reference.height);
    draw.fillStyle = "#102653";
    let size = box.fontSize * 2;
    do draw.font = `${size--}px RefSerif`;
    while (draw.measureText(studentName).width > reference.width);
    draw.textBaseline = "middle";
    draw.fillText(studentName, 0, reference.height / 2);
    const expected = ink(draw.getImageData(0, 0, reference.width, reference.height).data);
    expect(printed / expected).toBeGreaterThan(0.85);
    expect(printed / expected).toBeLessThan(1.2);
  });

  it("leaves no gap inside joined script lettering", async () => {
    const blank = await PDFDocument.create();
    blank.addPage([842, 595]).drawRectangle({ width: 1, height: 1, opacity: 0 });
    const box = { ...placeholderLayout().fields[0], font: "script" as const, bold: false, wrap: false };
    const pdf = await renderCertificate({
      background: await blank.save(),
      layout: { fields: [box] },
      values: { recipient_name: "Bhattacharyya" },
      verifyUrl: "https://certificates.example.test/verify/x",
      title: "gap",
    });
    const image = await loadImage(await pdfToPng(pdf, 2));
    const context = createCanvas(image.width, image.height).getContext("2d");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(box.x * 2, box.y * 2, box.width * 2, box.height * 2);
    const inked = Array.from({ length: box.width * 2 }, (_, x) =>
      Array.from({ length: box.height * 2 }, (_, y) => data[(y * box.width * 2 + x) * 4]).some((red) => red < 200),
    );
    const word = inked.slice(inked.indexOf(true), inked.lastIndexOf(true) + 1);
    const widestGap = Math.max(
      ...word
        .map((v) => (v ? "1" : "0"))
        .join("")
        .split("1")
        .map((run) => run.length),
    );
    expect(widestGap).toBeLessThan(16);
  });

  it("fills wording paragraphs and asks for their custom values", async () => {
    const template = await uploadTemplate(admin, { labId: ids.iedc, name: "Wording", buffer: await placeholderArtwork() });
    const layout = placeholderLayout();
    layout.fields = layout.fields.filter((f) => !["programme_name", "start_date", "end_date"].includes(f.key));
    layout.fields.push(
      fieldSchema.parse({
        id: "body",
        key: "body_text",
        label: "Wording",
        x: 120,
        y: 300,
        width: 600,
        height: 80,
        wrap: true,
        dateFormat: "DD.MM.YYYY",
        accentColor: "#1f3f7d",
        text: "Of {branch}, for the {programme_name} held from {start_date} to {end_date}.",
      }),
    );
    await saveDraft(admin, template.id, { layout });
    await activateTemplate(admin, template.id, true);
    await expect(issue({ templateId: template.id })).rejects.toThrow(/Branch is required/);

    const { pdf } = await fileOf((await issue({ templateId: template.id, customFields: { branch: "CSE" } })).id);
    const text = (await pdfText(pdf)).replace(/\s+/g, " ");
    for (const part of ["CSE", "Summer Internship", "18.05.2026", "31.07.2026"]) expect(text).toContain(part);
    expect(text).not.toContain("{");

    // The supplied generator's column names (name, branch, season, DD.MM.YYYY) work unchanged.
    const csv = "name,branch,season,start_date,end_date,cert_id\nArya Gupta,CSE,Winter,15.12.2026,28.02.2027,20260311";
    const batch = await createBatch(professor, { labId: ids.iedc, templateId: template.id, buffer: Buffer.from(csv), fileName: "s.csv" });
    expect(await validateBatch(professor, batch.id, batch.mapping)).toMatchObject({ validRows: 1, invalidRows: 0 });
  });

  it("validates input", async () => {
    await expect(issue({ studentName: "   " })).rejects.toThrow(/full name/);
    await expect(issue({ endDate: "2026-01-01" })).rejects.toThrow(/before start/);
    await expect(issue({ startDate: "31/02/2026" })).rejects.toThrow(/valid date/);
    await expect(issue({ templateId: ids.otherTemplate })).rejects.toThrow(/does not belong/);
  });

  it("is idempotent", async () => {
    const key = crypto.randomUUID();
    const [a, b] = await Promise.allSettled([
      issueCertificate(professor, input(), { idempotencyKey: key }),
      issueCertificate(professor, input(), { idempotencyKey: key }),
    ]);
    const again = await issueCertificate(professor, input(), { idempotencyKey: key });
    expect(await db.certificate.count({ where: { idempotencyKey: `${professor.id}:${key}` } })).toBe(1);
    expect([a, b].some((r) => r.status === "fulfilled" && r.value.certificateNumber === again.certificateNumber)).toBe(true);
    await expect(issueCertificate(professor, input({ studentName: "Other Person" }), { idempotencyKey: key })).rejects.toMatchObject({
      status: 409,
    });
  });

  it("never exposes a certificate whose storage failed, and can retry it", async () => {
    const key = crypto.randomUUID();
    const dir = process.env.STORAGE_LOCAL_DIR!;
    const spy = vi.spyOn(storage(), "put").mockRejectedValueOnce(new Error("disk full"));
    await expect(issueCertificate(professor, input({ studentName: "Retry Me" }), { idempotencyKey: key })).rejects.toMatchObject({
      code: "GENERATION_FAILED",
    });
    spy.mockRestore();
    const failed = await db.certificate.findFirstOrThrow({ where: { studentName: "Retry Me" } });
    expect(failed).toMatchObject({ status: "FAILED", fileKey: null });
    expect(await verifyCertificate(failed.certificateNumber)).toEqual({ result: "NOT_VALID" });
    const retried = await issueCertificate(professor, input({ studentName: "Retry Me" }), { idempotencyKey: key });
    expect(retried).toMatchObject({ status: "ISSUED", certificateNumber: failed.certificateNumber });
    expect(dir).toBeTruthy();
  });
});

describe("retries and limits", () => {
  it("re-checks the rules when a failed certificate is retried", async () => {
    const key = crypto.randomUUID();
    const spy = vi.spyOn(storage(), "put").mockRejectedValueOnce(new Error("disk full"));
    await expect(issueCertificate(professor, input({ studentName: "Closed Lab" }), { idempotencyKey: key })).rejects.toThrow();
    spy.mockRestore();
    await db.lab.update({ where: { id: ids.iedc }, data: { active: false } });
    await expect(issueCertificate(professor, input({ studentName: "Closed Lab" }), { idempotencyKey: key })).rejects.toThrow(/not active/);
    await db.lab.update({ where: { id: ids.iedc }, data: { active: true } });
  });

  it("rate limits public verification", async () => {
    const { GET } = await import("@/app/api/public/verify/[number]/route");
    const call = () =>
      GET(new Request("https://certificates.example.test/api/public/verify/x"), { params: Promise.resolve({ number: "x" }) });
    const statuses: number[] = [];
    // Without a trusted proxy the shared bucket holds 30 x 20 requests a minute.
    for (let i = 0; i < 1250; i++) statuses.push((await call()).status);
    expect(statuses).toContain(429);
  });
});

describe("access control", () => {
  it("blocks other laboratories", async () => {
    const mine = await issue();
    await expect(issue({}, outsider)).rejects.toMatchObject({ status: 403 });
    await expect(getCertificate(outsider, mine.id)).rejects.toMatchObject({ status: 404 });
    await expect(downloadCertificate(outsider, mine.id)).rejects.toMatchObject({ status: 404 });
    expect((await listCertificates(outsider, {})).total).toBe(0);
    expect((await listCertificates(outsider, { labId: ids.iedc })).total).toBe(0);
  });

  it("rejects unauthenticated and cross-site requests", async () => {
    const call = (route: typeof issueRoute, headers: Record<string, string>) =>
      route(new Request("https://certificates.example.test/api/x", { method: "POST", headers, body: "{}" }), {
        params: Promise.resolve({}),
      });
    const origin = "https://certificates.example.test";
    expect((await call(issueRoute, { origin })).status).toBe(401);
    expect((await call(inviteRoute, { origin })).status).toBe(401);
    expect((await call(issueRoute, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("invites by one-time link; suspension ends sessions and issuing", async () => {
    const invited = await inviteUser(admin, {
      email: "new@example.test",
      name: "New Professor",
      role: "PROFESSOR",
      labs: [{ labId: ids.iedc, canRevoke: false }],
    });
    expect(invited.link).toContain("/set-password#");
    await expect(login("new@example.test", "anything-at-all")).rejects.toMatchObject({ status: 401 });
    const { setPasswordWithToken } = await import("@/server/auth");
    const token = invited.link.split("#")[1];
    await setPasswordWithToken(token, "correct horse battery");
    await expect(setPasswordWithToken(token, "correct horse battery")).rejects.toThrow(/invalid or has expired/);
    const session = await login("new@example.test", "correct horse battery");
    expect(await actorForToken(session.token)).toMatchObject({ role: "PROFESSOR" });
    expect((await db.user.findUniqueOrThrow({ where: { id: invited.user.id } })).passwordHash).toMatch(/^\$argon2id\$/);
    await updateUser(admin, invited.user.id, { status: "SUSPENDED" });
    expect(await actorForToken(session.token)).toBeNull();
    expect(await actorForUser(invited.user.id)).toBeNull();
    await expect(login("new@example.test", "correct horse battery")).rejects.toMatchObject({ status: 401 });
    await expect(inviteUser(professor, { email: "x@example.test", name: "Xx", role: "SUPER_ADMIN", labs: [] })).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("verification and revocation", () => {
  it("shows only public fields, then revoked while keeping history", async () => {
    const issued = await issue({ studentName: "Revoke Target" });
    const valid = await verifyCertificate(issued.certificateNumber.toLowerCase());
    expect(valid).toMatchObject({ result: "VALID", studentName: "Revoke Target", laboratory: "IEDC Lab" });
    expect(Object.keys(valid).sort()).toEqual([
      "certificateNumber",
      "endDate",
      "institution",
      "issueDate",
      "laboratory",
      "programme",
      "result",
      "startDate",
      "studentName",
    ]);

    await expect(revokeCertificate(professor, issued.id, "Issued in error")).rejects.toMatchObject({ status: 403 });
    await expect(revokeCertificate(admin, issued.id, "  ")).rejects.toThrow(/reason/);
    await revokeCertificate(admin, issued.id, "Issued in error");
    await expect(revokeCertificate(admin, issued.id, "Issued in error")).rejects.toMatchObject({ status: 409 });

    const after = await verifyCertificate(issued.certificateNumber);
    expect(after).toMatchObject({ result: "REVOKED" });
    expect(JSON.stringify(after)).not.toMatch(/asha@example|in error/);
    expect((await downloadCertificate(admin, issued.id)).pdf.length).toBeGreaterThan(1000);
    const detail = await getCertificate(admin, issued.id);
    expect(detail.history.map((h) => h.action)).toEqual(expect.arrayContaining(["CERTIFICATE_ISSUED", "CERTIFICATE_REVOKED"]));
  });

  it("reports unknown numbers and database outages", async () => {
    expect(await verifyCertificate("IEDC-2026-ZZZZZZZZ")).toEqual({ result: "NOT_FOUND" });
    expect(await verifyCertificate("' OR 1=1")).toEqual({ result: "NOT_FOUND" });
    const spy = vi.spyOn(db.certificate, "findUnique").mockRejectedValueOnce(new Error("connection refused"));
    expect(await verifyCertificate("IEDC-2026-ZZZZZZZZ")).toEqual({ result: "UNAVAILABLE" });
    spy.mockRestore();
  });
});

describe("email", () => {
  it("delivery status never changes the certificate", async () => {
    const issued = await issue({ studentName: "Mail Student" });
    const delivery = await queueCertificateEmail(professor, issued);
    await deliverEmail(delivery.id);
    expect(await db.emailDelivery.findUniqueOrThrow({ where: { id: delivery.id } })).toMatchObject({ status: "SENT" });

    const second = await queueCertificateEmail(professor, issued);
    const spy = vi.spyOn(storage(), "get").mockRejectedValueOnce(new Error("smtp down"));
    await expect(deliverEmail(second.id)).rejects.toThrow();
    spy.mockRestore();
    expect(await db.emailDelivery.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({ status: "FAILED" });
    expect((await db.certificate.findUniqueOrThrow({ where: { id: issued.id } })).status).toBe("ISSUED");
  });
});

describe("bulk generation", () => {
  const drain = async (batchId: string) => {
    const rows = await db.batchRow.findMany({ where: { batchId, status: "QUEUED" } });
    for (let i = 0; i < rows.length; i += 3) await Promise.all(rows.slice(i, i + 3).map((r) => processRow(r.id, true)));
  };

  it("handles 100 CSV rows with invalid and duplicate rows, then retries without duplicating", async () => {
    const lines = ["student_name,student_email,programme_name,start_date,end_date"];
    for (let i = 1; i <= 92; i++) lines.push(`Bulk Student ${i},,Summer Internship,2026-05-18,2026-07-31`);
    lines.push(
      ",,Summer Internship,2026-05-18,2026-07-31",
      "Bad Date,,Summer Internship,31/02/2026,2026-07-31",
      "Bad Range,,Summer Internship,2026-07-31,2026-05-18",
      "Bad Programme,,Underwater Basket Weaving,2026-05-18,2026-07-31",
      "Bad Email,not-an-email,Summer Internship,2026-05-18,2026-07-31",
      `${"X".repeat(150)},,Summer Internship,2026-05-18,2026-07-31`,
      "Bulk Student 1,,Summer Internship,2026-05-18,2026-07-31",
      "=cmd|calc,,Summer Internship,2026-05-18,2026-07-31",
    );
    const batch = await createBatch(professor, {
      labId: ids.iedc,
      templateId: ids.template,
      buffer: Buffer.from(lines.join("\n")),
      fileName: "students.csv",
    });
    expect(batch.totalRows).toBe(100);
    const ready = await validateBatch(professor, batch.id, batch.mapping);
    expect(ready).toMatchObject({ status: "READY", validRows: 93, invalidRows: 6, duplicateRows: 1 });
    await expect(getBatch(outsider, batch.id)).rejects.toMatchObject({ status: 404 });

    const before = await db.certificate.count({ where: { batchId: batch.id } });
    expect(before).toBe(0);
    await confirmBatch(professor, batch.id, { includeDuplicates: false, sendEmail: false });
    await expect(confirmBatch(professor, batch.id, { includeDuplicates: false, sendEmail: false })).rejects.toMatchObject({ status: 409 });

    // One row hits a storage failure on its final attempt.
    const spy = vi.spyOn(storage(), "put").mockRejectedValueOnce(new Error("temporary outage"));
    await drain(batch.id);
    spy.mockRestore();
    expect(await db.batch.findUniqueOrThrow({ where: { id: batch.id } })).toMatchObject({
      status: "COMPLETED_WITH_ERRORS",
      issuedRows: 92,
      failedRows: 1,
    });

    await retryFailed(professor, batch.id);
    await drain(batch.id);
    // A worker replaying an already-issued row changes nothing.
    const done = await db.batchRow.findFirstOrThrow({ where: { batchId: batch.id, status: "ISSUED" } });
    await db.batchRow.update({ where: { id: done.id }, data: { status: "QUEUED" } });
    await db.batch.update({ where: { id: batch.id }, data: { status: "PROCESSING" } });
    await processRow(done.id, true);

    const certificates = await db.certificate.findMany({ where: { batchId: batch.id } });
    expect(certificates).toHaveLength(93);
    expect(new Set(certificates.map((c) => c.certificateNumber)).size).toBe(93);
    expect(certificates.every((c) => c.status === "ISSUED")).toBe(true);
    expect(await db.batch.findUniqueOrThrow({ where: { id: batch.id } })).toMatchObject({ issuedRows: 93, failedRows: 0 });

    const printed = await PDFDocument.load((await batchPrintPdf(professor, batch.id)).body);
    expect(printed.getPageCount()).toBe(await db.certificate.count({ where: { batchId: batch.id, status: "ISSUED" } }));
    await expect(batchPrintPdf(outsider, batch.id)).rejects.toMatchObject({ status: 404 });
    await expect(emailBatch(outsider, batch.id)).rejects.toMatchObject({ status: 404 });
    const { stream } = await batchZip(professor, batch.id);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    const zip = Buffer.concat(chunks);
    // End-of-central-directory record holds the entry count.
    expect(zip.readUInt16LE(zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 10)).toBe(93);
    expect(zip.includes(Buffer.from("_Bulk_Student_1.pdf"))).toBe(true);

    const report = (await batchReport(professor, batch.id, { format: "csv", failuresOnly: false })).body.toString("utf8");
    for (const c of certificates) expect(report).toContain(c.certificateNumber);
    const failures = (await batchReport(professor, batch.id, { format: "csv", failuresOnly: true })).body.toString("utf8");
    expect(failures).toContain("Student name is missing");
    expect(failures.trim().split("\r\n")).toHaveLength(1 + 7);
  }, 240_000);

  it("reads XLSX with Excel dates, serial numbers and manual column mapping", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("s");
    sheet.addRow(["Full Name", "Joined", "Left"]);
    sheet.addRow(["Excel Date", new Date("2026-12-01T00:00:00Z"), new Date("2027-01-15T00:00:00Z")]);
    sheet.addRow(["Excel Serial", 46357, 46402]);
    const batch = await createBatch(professor, {
      labId: ids.iedc,
      templateId: ids.template,
      programmeId: ids.winter,
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
      fileName: "students.xlsx",
    });
    const ready = await validateBatch(professor, batch.id, { student_name: "Full Name", start_date: "Joined", end_date: "Left" });
    expect(ready).toMatchObject({ validRows: 2, invalidRows: 0 });
    const rows = await db.batchRow.findMany({ where: { batchId: batch.id }, orderBy: { rowNumber: "asc" } });
    expect(rows[0].data).toMatchObject({ startDate: "2026-12-01", endDate: "2027-01-15" });
    expect(rows[1].data).toMatchObject({ startDate: "2026-12-01", endDate: "2027-01-15" });
  });
});

describe("HTML templates, optional QR and assignment", () => {
  const css = `body { margin: 0; width: 1123px; height: 794px; position: relative; font-family: sans-serif; }
    h1 { position: absolute; top: 80px; left: 0; width: 100%; margin: 0; text-align: center; color: #102653; }
    [data-field] { position: absolute; left: 160px; width: 800px; text-align: center; }`;
  const page = `<!doctype html><html><head><link rel="stylesheet" href="style.css"></head><body>
    <h1>Workshop Certificate</h1>
    <div data-field="recipient_name" style="top:300px;height:60px;font-size:40px;font-weight:700">SAMPLE NAME</div>
    <div data-field="certificate_number" style="top:40px;height:24px;font-size:14px">NUMBER</div>
    <div data-field="qr_code" style="top:620px;left:940px;width:130px;height:130px"></div>
  </body></html>`;
  const assets = [{ name: "style.css", buffer: Buffer.from(css) }];
  let html = "";

  const upload = (source: string, files = assets) =>
    uploadTemplate(admin, { labId: ids.iedc, name: "Workshop", buffer: Buffer.from(source), assets: files });

  it("maps data-field elements and keeps only the static artwork", async () => {
    const template = await upload(page);
    html = template.id;
    expect(template).toMatchObject({ sourceType: "html", pageWidth: expect.closeTo(842, 0), pageHeight: expect.closeTo(595, 0) });
    const layout = template.layout as { fields: { key: string; x: number; y: number; width: number; color: string }[] };
    expect(layout.fields.map((f) => f.key)).toEqual(["recipient_name", "certificate_number", "qr_code"]);
    expect(layout.fields[0]).toMatchObject({ x: 120, y: 225, width: 600 });
    const artwork = await pdfText(await storage().get(template.backgroundKey));
    expect(artwork).toContain("Workshop Certificate");
    expect(artwork).not.toContain("SAMPLE NAME");
    await activateTemplate(admin, template.id, true);
  });

  it("refuses missing files and external resources", async () => {
    await expect(upload(page, [])).rejects.toThrow(/style\.css/);
    const remote = page.replace("<h1>", '<img src="http://127.0.0.1:5440/x.png"><h1>');
    await expect(upload(remote)).rejects.toMatchObject({ status: 400 });
    await expect(upload(page, [{ name: "../x.css", buffer: Buffer.from("") }])).rejects.toThrow(/not allowed/);
  });

  it("issues with and without a QR code, both verifiable", async () => {
    const withCode = await issue({ templateId: html, studentName: "With Code" });
    expect(withCode.qrEnabled).toBe(true);
    const first = await fileOf(withCode.id);
    expect(await decodeQr(first.pdf)).toBe(`https://certificates.example.test/verify/${withCode.certificateNumber}`);
    expect(await pdfText(first.pdf)).toContain("With Code");

    await expect(issue({ templateId: html, qr: false })).rejects.toMatchObject({ status: 403 });
    const without = await issueCertificate(admin, input({ templateId: html, studentName: "No Code", qr: false }), {
      idempotencyKey: crypto.randomUUID(),
    });
    expect(without).toMatchObject({ status: "ISSUED", qrEnabled: false });
    expect(await decodeQr((await fileOf(without.id)).pdf)).toBeUndefined();
    for (const c of [withCode, without]) {
      expect(await verifyCertificate(c.certificateNumber)).toMatchObject({ result: "VALID" });
    }
    expect(await db.verificationEvent.count({ where: { certificateNumber: without.certificateNumber, labId: ids.iedc } })).toBe(1);
  });

  it("follows the template and institution settings, and leaves old PDFs alone", async () => {
    const before = await issue({ templateId: html, studentName: "Before Change" });
    await setTemplateOptions(admin, html, { programmeId: null, qrEnabled: false });
    expect(await issue({ templateId: html })).toMatchObject({ qrEnabled: false });
    await setTemplateOptions(admin, html, { programmeId: null, qrEnabled: null });
    await db.setting.create({ data: { key: "qrDefault", value: false } });
    expect(await issue({ templateId: html })).toMatchObject({ qrEnabled: false });
    await db.setting.update({ where: { key: "qrDefault" }, data: { value: true } });

    const revision = await uploadTemplate(admin, {
      labId: ids.iedc,
      name: "",
      buffer: Buffer.from(page.replace("Workshop Certificate", "Revised Certificate")),
      replaces: html,
    });
    expect(revision).toMatchObject({ version: 2, status: "DRAFT", name: "Workshop" });
    await activateTemplate(admin, revision.id, true);
    const after = await fileOf(before.id);
    expect(sha256(after.pdf)).toBe(before.sha256);
    expect(await pdfText(after.pdf)).toContain("Workshop Certificate");
    html = revision.id;
  });

  it("restricts a template to its programme, including in bulk", async () => {
    await setTemplateOptions(admin, html, { programmeId: ids.winter, qrEnabled: null });
    await expect(issue({ templateId: html })).rejects.toThrow(/not assigned to that programme/);
    await expect(issue({ templateId: html, programmeId: ids.winter })).resolves.toMatchObject({ status: "ISSUED" });
    const csv =
      "student_name,programme_name,start_date,end_date\nA Person,Summer Internship,2026-05-18,2026-07-31\nB Person,Winter Internship,2026-12-01,2027-01-15";
    const batch = await createBatch(professor, { labId: ids.iedc, templateId: html, buffer: Buffer.from(csv), fileName: "p.csv" });
    expect(await validateBatch(professor, batch.id, batch.mapping)).toMatchObject({ validRows: 1, invalidRows: 1 });
    await expect(confirmBatch(professor, batch.id, { includeDuplicates: false, sendEmail: false, qr: false })).rejects.toMatchObject({
      status: 403,
    });
    await confirmBatch(admin, batch.id, { includeDuplicates: false, sendEmail: false }).catch(() => {});
    await db.setting.create({ data: { key: "professorsMayChooseQr", value: true } });
    await confirmBatch(professor, batch.id, { includeDuplicates: false, sendEmail: false, qr: false });
    const row = await db.batchRow.findFirstOrThrow({ where: { batchId: batch.id, status: "QUEUED" } });
    // The stored choice still applies if the permission is withdrawn mid-run.
    await db.setting.delete({ where: { key: "professorsMayChooseQr" } });
    await processRow(row.id, true);
    expect(await db.certificate.findFirstOrThrow({ where: { batchId: batch.id } })).toMatchObject({ status: "ISSUED", qrEnabled: false });
  });

  it("hides deactivated and other laboratories' templates from professors", async () => {
    const names = async (actor: Actor) => (await listTemplates(actor)).map((t) => t.id);
    expect(await names(professor)).toContain(html);
    expect(await names(outsider)).not.toContain(html);
    await deactivateTemplate(admin, html);
    expect(await names(professor)).not.toContain(html);
    await expect(issue({ templateId: html, programmeId: ids.winter })).rejects.toThrow(/not active/);
    await expect(saveDraft(admin, html, { layout: placeholderLayout() })).rejects.toMatchObject({ status: 409 });
  });
});
