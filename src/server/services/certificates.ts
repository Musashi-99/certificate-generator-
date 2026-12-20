import { randomUUID } from "node:crypto";
import type { Certificate, Prisma } from "@prisma/client";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { generateCertificateNumber, verificationUrl } from "@/lib/certificate-number";
import { fromDbDate, parseDate, today, toDbDate } from "@/lib/dates";
import { env } from "@/lib/env";
import { type Layout, inputFields, layoutSchema } from "@/lib/layout";
import { audit } from "../audit";
import { sha256 } from "../auth";
import { type Actor, canRevoke, certificateScope, requireLabAccess } from "../authz";
import { db } from "../db";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { log } from "../log";
import { pdfToPng } from "../pdf/raster";
import { resolveQr, withQr } from "../qr";
import { renderCertificate, RenderError } from "../pdf/render";
import { storage } from "../storage";

const date = z.string().transform((value, ctx) => {
  const parsed = parseDate(value);
  if (!parsed) ctx.addIssue({ code: "custom", message: "Enter a valid date (YYYY-MM-DD or DD/MM/YYYY)" });
  return parsed ?? "";
});

export const issueSchema = z.object({
  labId: z.string().min(1, "Choose a laboratory"),
  templateId: z.string().min(1, "Choose a template"),
  programmeId: z.string().min(1, "Choose a programme"),
  studentName: z
    .string()
    .transform((v) => v.normalize("NFC").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, "Enter the student's full name").max(100, "Name is too long")),
  studentEmail: z.union([z.literal(""), z.string().trim().toLowerCase().pipe(z.email("Invalid email address").max(200))]).default(""),
  startDate: date,
  endDate: date,
  customFields: z.record(z.string(), z.string().trim().max(200)).default({}),
  /** Overrides the QR setting; needs permission when it differs from the default. */
  qr: z.boolean().optional(),
});
export type IssueInput = z.input<typeof issueSchema>;

export const LEASE_MS = 90_000;

/** Checks permission and business rules; used by preview, single issue and bulk rows. */
export async function prepareIssue(actor: Actor, input: unknown, trustedQr = false) {
  const data = issueSchema.parse(input);
  requireLabAccess(actor, data.labId);
  const [lab, template, programme] = await Promise.all([
    db.lab.findUnique({ where: { id: data.labId } }),
    db.template.findUnique({ where: { id: data.templateId } }),
    db.programme.findUnique({ where: { id: data.programmeId } }),
  ]);
  if (!lab?.active) throw badRequest("This laboratory is not active");
  if (!template || template.labId !== lab.id) throw badRequest("The template does not belong to this laboratory");
  if (!programme || programme.labId !== lab.id || !programme.active) throw badRequest("The programme is not available in this laboratory");
  if (template.programmeId && template.programmeId !== programme.id) throw badRequest("This template is not assigned to that programme");
  if (data.endDate < data.startDate) throw badRequest("End date cannot be before start date");

  const layout = layoutSchema.parse(template.layout);
  const customFields: Record<string, string> = {};
  for (const field of inputFields(layout)) {
    const value = data.customFields[field.key] ?? "";
    if (field.required && !value) throw badRequest(`${field.label} is required`);
    customFields[field.key] = value;
  }
  const qrEnabled = await resolveQr(actor, template, layout, data.qr, trustedQr);
  return { data: { ...data, customFields }, lab, template, programme, layout, qrEnabled };
}

function renderValues(c: {
  studentName: string;
  certificateNumber: string;
  programmeName: string;
  labName: string;
  startDate: string;
  endDate: string;
  issueDate: string;
  customFields: Record<string, string>;
}) {
  return {
    ...c.customFields,
    recipient_name: c.studentName,
    certificate_number: c.certificateNumber,
    programme_name: c.programmeName,
    laboratory_name: c.labName,
    start_date: c.startDate,
    end_date: c.endDate,
    issue_date: c.issueDate,
  };
}

/** Watermarked PNG of exactly what would be issued. No record or certificate number is created. */
export async function previewCertificate(actor: Actor, input: unknown) {
  const { data, lab, template, programme, layout, qrEnabled } = await prepareIssue(actor, input);
  if (template.status !== "ACTIVE") throw badRequest("The template is not active");
  const pdf = await renderCertificate({
    background: await storage().get(template.backgroundKey),
    layout: withQr(layout, qrEnabled),
    values: renderValues({
      ...data,
      certificateNumber: "PREVIEW-ONLY",
      programmeName: programme.name,
      labName: lab.name,
      issueDate: today(env.timezone),
    }),
    verifyUrl: verificationUrl(env.baseUrl, "PREVIEW"),
    title: "Preview",
    watermark: true,
  });
  return pdfToPng(pdf, 1.5);
}

function sameRequest(c: Certificate, data: z.output<typeof issueSchema>) {
  return (
    c.labId === data.labId &&
    c.templateId === data.templateId &&
    c.programmeId === data.programmeId &&
    c.studentName === data.studentName &&
    (data.qr === undefined || c.qrEnabled === data.qr) &&
    (c.studentEmail ?? "") === data.studentEmail &&
    fromDbDate(c.startDate) === data.startDate &&
    fromDbDate(c.endDate) === data.endDate &&
    Object.entries(data.customFields).every(([k, v]) => (c.customFields as Record<string, string>)[k] === v)
  );
}

const uniqueViolation = (error: unknown) => (error as { code?: string }).code === "P2002";

async function reserve(actor: Actor, input: unknown, idempotencyKey: string, batchId?: string) {
  const existing = await db.certificate.findUnique({ where: { idempotencyKey } });
  if (existing?.status === "ISSUED" || existing?.status === "REVOKED") return existing;
  // Also applies to retries: permissions and business rules may have changed since the first attempt.
  const { data, lab, template, programme, layout, qrEnabled } = await prepareIssue(actor, input, Boolean(batchId));
  // A batch keeps the version it was validated against even if a newer one is activated mid-run.
  if (template.status !== "ACTIVE" && !(batchId && template.approvedAt)) throw badRequest("The template is not active");
  if (existing) return existing;
  const issueDate = today(env.timezone);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.certificate.create({
        data: {
          certificateNumber: generateCertificateNumber(lab.code, Number(issueDate.slice(0, 4))),
          idempotencyKey,
          studentName: data.studentName,
          studentEmail: data.studentEmail || null,
          labId: lab.id,
          programmeId: programme.id,
          programmeName: programme.name,
          startDate: toDbDate(data.startDate),
          endDate: toDbDate(data.endDate),
          issueDate: toDbDate(issueDate),
          customFields: data.customFields,
          templateId: template.id,
          templateVersion: template.version,
          qrEnabled,
          layoutSnapshot: { ...layout, labName: lab.name, page: { width: template.pageWidth, height: template.pageHeight } },
          issuedById: actor.id,
          batchId,
        },
      });
    } catch (error) {
      if (!uniqueViolation(error)) throw error;
      const raced = await db.certificate.findUnique({ where: { idempotencyKey } });
      if (raced) return raced;
    }
  }
  throw new AppError(503, "UNAVAILABLE", "Could not reserve a certificate number. Please retry.");
}

async function generate(certificate: Certificate, lockToken: string) {
  const template = await db.template.findUniqueOrThrow({ where: { id: certificate.templateId }, include: { lab: true } });
  const snapshot = certificate.layoutSnapshot as unknown as Layout & { labName: string };
  const pdf = await renderCertificate({
    background: await storage().get(template.backgroundKey),
    layout: withQr(snapshot, certificate.qrEnabled),
    values: renderValues({
      studentName: certificate.studentName,
      certificateNumber: certificate.certificateNumber,
      programmeName: certificate.programmeName,
      labName: snapshot.labName,
      startDate: fromDbDate(certificate.startDate),
      endDate: fromDbDate(certificate.endDate),
      issueDate: fromDbDate(certificate.issueDate),
      customFields: certificate.customFields as Record<string, string>,
    }),
    verifyUrl: verificationUrl(env.baseUrl, certificate.certificateNumber),
    title: certificate.certificateNumber,
  });
  const check = await PDFDocument.load(pdf);
  if (check.getPageCount() !== 1) throw new Error("Generated PDF failed validation");
  const key = `certificates/${template.lab.code}/${certificate.issueDate.getUTCFullYear()}/${certificate.certificateNumber}-${lockToken}.pdf`;
  await storage().put(key, pdf, "application/pdf");
  return { key, digest: sha256(pdf) };
}

/**
 * Issues at most one certificate per idempotency key. The record stays PENDING until the PDF is
 * stored and the status update commits; a lease stops two workers generating the same record.
 */
export async function issueCertificate(
  actor: Actor,
  input: unknown,
  options: { idempotencyKey: string; batchId?: string; sendEmail?: boolean },
): Promise<Certificate> {
  const key = `${options.batchId ? "batch" : actor.id}:${options.idempotencyKey}`;
  const record = await reserve(actor, input, key, options.batchId);
  requireLabAccess(actor, record.labId);
  if (record.issuedById !== actor.id) throw forbidden();
  if (!options.batchId && !sameRequest(record, issueSchema.parse(input))) {
    throw conflict("This request was already used for different details. Reload and try again.");
  }
  if (record.status === "ISSUED" || record.status === "REVOKED") return record;

  const lockToken = randomUUID().replace(/-/g, "").slice(0, 12);
  const claimed = await db.certificate.updateMany({
    where: {
      id: record.id,
      status: { in: ["PENDING", "FAILED"] },
      OR: [{ status: "FAILED" }, { lockedAt: null }, { lockedAt: { lt: new Date(Date.now() - LEASE_MS) } }],
    },
    data: { status: "PENDING", lockToken, lockedAt: new Date(), failureReason: null },
  });
  if (!claimed.count) throw new AppError(409, "IN_PROGRESS", "This certificate is already being generated. Try again shortly.");

  try {
    const { key: fileKey, digest } = await generate(record, lockToken);
    await db.$transaction(async (tx) => {
      const done = await tx.certificate.updateMany({
        where: { id: record.id, status: "PENDING", lockToken },
        data: { status: "ISSUED", fileKey, sha256: digest, issuedAt: new Date(), lockToken: null, lockedAt: null },
      });
      if (!done.count) throw new AppError(409, "IN_PROGRESS", "Another process took over this certificate");
      await audit(
        {
          actorId: actor.id,
          action: "CERTIFICATE_ISSUED",
          entity: "Certificate",
          entityId: record.id,
          labId: record.labId,
          metadata: { certificateNumber: record.certificateNumber, batchId: options.batchId ?? null },
        },
        tx,
      );
    });
  } catch (error) {
    const reason = error instanceof RenderError ? error.message : "PDF generation or storage failed";
    await db.certificate.updateMany({
      where: { id: record.id, lockToken },
      data: { status: "FAILED", failureReason: reason, lockToken: null, lockedAt: null },
    });
    log("error", "certificate_generation_failed", { certificateId: record.id, error: (error as Error).message });
    if (error instanceof AppError) throw error;
    throw new AppError(500, "GENERATION_FAILED", `${reason}. The certificate was not issued; you can retry.`);
  }

  const issued = await db.certificate.findUniqueOrThrow({ where: { id: record.id } });
  if (options.sendEmail && issued.studentEmail) {
    const { queueCertificateEmail } = await import("./email");
    // Email problems must never affect an issued certificate.
    await queueCertificateEmail(actor, issued).catch((e) => log("error", "email_queue_failed", { error: e.message }));
  }
  return issued;
}

export async function getCertificate(actor: Actor, id: string) {
  const certificate = await db.certificate.findFirst({
    where: { AND: [{ id }, certificateScope(actor)] },
    include: { lab: true, template: { select: { name: true, version: true } }, emails: { orderBy: { createdAt: "desc" } } },
  });
  if (!certificate) throw notFound("Certificate");
  const ids = [certificate.issuedById, certificate.revokedById].filter(Boolean) as string[];
  const [users, history] = await Promise.all([
    db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
    db.auditLog.findMany({ where: { entity: "Certificate", entityId: id }, orderBy: { createdAt: "asc" } }),
  ]);
  const name = (userId: string | null) => users.find((u) => u.id === userId)?.name ?? null;
  return {
    certificate,
    issuedBy: name(certificate.issuedById),
    revokedBy: name(certificate.revokedById),
    verificationUrl: verificationUrl(env.baseUrl, certificate.certificateNumber),
    history,
    canRevoke: certificate.status === "ISSUED" && canRevoke(actor, certificate),
  };
}

export const filterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  labId: z.string().optional(),
  programmeId: z.string().optional(),
  status: z.enum(["PENDING", "ISSUED", "FAILED", "REVOKED"]).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  issuedById: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export function certificateWhere(actor: Actor, filters: z.infer<typeof filterSchema>): Prisma.CertificateWhereInput {
  const { q, labId, programmeId, status, from, to, issuedById } = filters;
  return {
    AND: [
      certificateScope(actor),
      { labId: labId || undefined, programmeId: programmeId || undefined, status, issuedById: issuedById || undefined },
      { issueDate: { gte: from ? toDbDate(from) : undefined, lte: to ? toDbDate(to) : undefined } },
      q ? { OR: [{ studentName: { contains: q, mode: "insensitive" } }, { certificateNumber: { contains: q.toUpperCase() } }] } : {},
    ],
  };
}

export async function listCertificates(actor: Actor, raw: Record<string, string | undefined>, pageSize = 20) {
  const filters = filterSchema.parse(Object.fromEntries(Object.entries(raw).filter(([, v]) => v)));
  const where = certificateWhere(actor, filters);
  const [items, total] = await Promise.all([
    db.certificate.findMany({
      where,
      include: { lab: true },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * pageSize,
      take: pageSize,
    }),
    db.certificate.count({ where }),
  ]);
  const users = await db.user.findMany({ where: { id: { in: items.map((i) => i.issuedById) } }, select: { id: true, name: true } });
  return {
    items: items.map((i) => ({ ...i, issuedByName: users.find((u) => u.id === i.issuedById)?.name ?? "" })),
    total,
    page: filters.page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export const downloadName = (c: { certificateNumber: string; studentName: string }) =>
  `${c.certificateNumber}_${
    c.studentName
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "_")
      .replace(/[^A-Za-z0-9_]/g, "")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "certificate"
  }.pdf`;

export async function downloadCertificate(actor: Actor, id: string) {
  const { certificate } = await getCertificate(actor, id);
  if (!certificate.fileKey || !["ISSUED", "REVOKED"].includes(certificate.status)) throw notFound("Certificate file");
  const pdf = await storage().get(certificate.fileKey);
  await audit({ actorId: actor.id, action: "CERTIFICATE_DOWNLOADED", entity: "Certificate", entityId: id, labId: certificate.labId });
  return { pdf, fileName: downloadName(certificate) };
}

export async function revokeCertificate(actor: Actor, id: string, reason: string) {
  const trimmed = reason.trim();
  if (trimmed.length < 5 || trimmed.length > 500) throw badRequest("Give a reason of 5 to 500 characters");
  const { certificate } = await getCertificate(actor, id);
  if (!canRevoke(actor, certificate)) throw forbidden("You do not have permission to revoke this certificate");
  await db.$transaction(async (tx) => {
    const updated = await tx.certificate.updateMany({
      where: { id, status: "ISSUED" },
      data: { status: "REVOKED", revokedById: actor.id, revokedAt: new Date(), revocationReason: trimmed },
    });
    if (!updated.count) throw conflict("Only issued certificates can be revoked");
    await audit(
      {
        actorId: actor.id,
        action: "CERTIFICATE_REVOKED",
        entity: "Certificate",
        entityId: id,
        labId: certificate.labId,
        metadata: { reason: trimmed },
      },
      tx,
    );
  });
}
