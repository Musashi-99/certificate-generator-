import { randomUUID } from "node:crypto";
import { PassThrough } from "node:stream";
import type { RowStatus } from "@prisma/client";
import archiver from "archiver";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { fromDbDate, parseDate } from "@/lib/dates";
import { inputFields, layoutSchema } from "@/lib/layout";
import { audit } from "../audit";
import { type Actor, batchScope, requireLabAccess } from "../authz";
import { db } from "../db";
import { AppError, badRequest, conflict, notFound } from "../errors";
import { log } from "../log";
import { resolveQr } from "../qr";
import { BATCH_QUEUE, queue } from "../queue";
import { storage } from "../storage";
import { downloadName, issueCertificate, issueSchema } from "./certificates";
import { queueCertificateEmail } from "./email";
import { type Cell, readSheet, toCsv, toXlsx } from "./spreadsheet";
import { actorForUser } from "./users";

export const BASE_COLUMNS = [
  { key: "student_name", label: "Student name", required: true },
  { key: "student_email", label: "Student email", required: false },
  { key: "programme_name", label: "Programme", required: false },
  { key: "start_date", label: "Start date", required: false },
  { key: "end_date", label: "End date", required: false },
];

const ALIASES: Record<string, string[]> = {
  student_name: ["studentname", "name", "fullname", "recipient", "recipientname", "student"],
  student_email: ["studentemail", "email", "emailaddress", "mail"],
  programme_name: ["programmename", "programme", "program", "programname", "activity", "season"],
  start_date: ["startdate", "fromdate", "from", "start"],
  end_date: ["enddate", "todate", "to", "end"],
};

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function suggestMapping(headers: string[], keys: string[]) {
  const mapping: Record<string, string> = {};
  for (const key of keys) {
    const names = ALIASES[key] ?? [normalise(key)];
    const found = headers.find((h) => names.includes(normalise(h)) && !Object.values(mapping).includes(h));
    if (found) mapping[key] = found;
  }
  return mapping;
}

export async function batchColumns(templateId: string) {
  const template = await db.template.findUniqueOrThrow({ where: { id: templateId } });
  const custom = inputFields(layoutSchema.parse(template.layout));
  return [...BASE_COLUMNS, ...custom];
}

export async function getBatch(actor: Actor, id: string) {
  const batch = await db.batch.findFirst({ where: { AND: [{ id }, batchScope(actor)] }, include: { lab: true, template: true } });
  if (!batch) throw notFound("Batch");
  return batch;
}

export function listBatches(actor: Actor, take = 50) {
  return db.batch.findMany({ where: batchScope(actor), include: { lab: true }, orderBy: { createdAt: "desc" }, take });
}

export async function createBatch(
  actor: Actor,
  input: { labId: string; templateId: string; programmeId?: string; buffer: Buffer; fileName: string },
) {
  requireLabAccess(actor, input.labId);
  const template = await db.template.findUnique({ where: { id: input.templateId } });
  if (!template || template.labId !== input.labId || template.status !== "ACTIVE") {
    throw badRequest("Choose an active template for this laboratory");
  }
  if (input.programmeId) {
    const programme = await db.programme.findUnique({ where: { id: input.programmeId } });
    if (!programme || programme.labId !== input.labId || !programme.active) {
      throw badRequest("The programme is not available in this laboratory");
    }
    if (template.programmeId && template.programmeId !== programme.id) {
      throw badRequest("This template is not assigned to that programme");
    }
  }
  const sheet = await readSheet(input.buffer, input.fileName);
  const id = randomUUID();
  const uploadKey = `batches/${id}/source-upload.${input.fileName.toLowerCase().endsWith(".xlsx") ? "xlsx" : "csv"}`;
  await storage().put(uploadKey, input.buffer, "application/octet-stream");
  const columns = await batchColumns(template.id);
  const batch = await db.batch.create({
    data: {
      id,
      labId: input.labId,
      templateId: template.id,
      programmeId: input.programmeId || template.programmeId,
      createdById: actor.id,
      fileName: input.fileName,
      uploadKey,
      headers: sheet.headers,
      totalRows: sheet.rows.length,
      mapping: suggestMapping(
        sheet.headers,
        columns.map((c) => c.key),
      ),
      rows: { create: sheet.rows.map((r) => ({ rowNumber: r.rowNumber, raw: r.values, idempotencyKey: `${id}:${r.rowNumber}` })) },
    },
  });
  await audit({
    actorId: actor.id,
    action: "BATCH_CREATED",
    entity: "Batch",
    entityId: id,
    labId: input.labId,
    metadata: { rows: sheet.rows.length },
  });
  return batch;
}

type RowData = { studentName: string; studentEmail: string; programmeId: string; startDate: string; endDate: string };
const duplicateKey = (d: RowData) => [d.studentName.toLowerCase(), d.studentEmail, d.programmeId, d.startDate, d.endDate].join("|");

export const mappingSchema = z.record(z.string(), z.string().max(200));

export async function validateBatch(actor: Actor, id: string, mappingInput: unknown, options: { requireEmail?: boolean } = {}) {
  const batch = await getBatch(actor, id);
  if (batch.createdById !== actor.id) throw badRequest("Only the person who uploaded this file can validate it");
  const mapping = mappingSchema.parse(mappingInput);
  const headers = batch.headers as string[];
  for (const header of Object.values(mapping)) if (header && !headers.includes(header)) throw badRequest(`Unknown column "${header}"`);
  if (!mapping.student_name) throw badRequest("Map the student name column");

  const claimed = await db.batch.updateMany({ where: { id, status: { in: ["UPLOADED", "READY"] } }, data: { status: "VALIDATING" } });
  if (!claimed.count) throw conflict("This batch can no longer be changed");

  try {
    const [rows, programmes, columns, issued] = await Promise.all([
      db.batchRow.findMany({ where: { batchId: id }, orderBy: { rowNumber: "asc" } }),
      db.programme.findMany({ where: { labId: batch.labId, active: true } }),
      batchColumns(batch.templateId),
      db.certificate.findMany({
        where: { labId: batch.labId, status: "ISSUED" },
        select: { studentName: true, studentEmail: true, programmeId: true, startDate: true, endDate: true },
      }),
    ]);
    const existing = new Set(
      issued.map((c) =>
        duplicateKey({ ...c, studentEmail: c.studentEmail ?? "", startDate: fromDbDate(c.startDate), endDate: fromDbDate(c.endDate) }),
      ),
    );
    const seen = new Map<string, number>();
    const counts = { VALID: 0, INVALID: 0, DUPLICATE: 0 };

    for (const row of rows) {
      const raw = row.raw as Record<string, Cell>;
      const read = (key: string): Cell => (mapping[key] ? (raw[mapping[key]] ?? "") : "");
      const errors: string[] = [];
      const name = String(read("student_name")).trim();
      if (!name) errors.push("Student name is missing");

      const programmeText = String(read("programme_name")).trim();
      const programme = programmeText
        ? // "Winter" is accepted for the programme "Winter Internship".
          programmes.find((p) => [programmeText, `${programmeText} internship`].some((n) => n.toLowerCase() === p.name.toLowerCase()))
        : programmes.find((p) => p.id === batch.programmeId);
      if (!programme) {
        errors.push(programmeText ? `Programme "${programmeText}" is not configured for this laboratory` : "Programme is missing");
      }

      if (programme && batch.template.programmeId && programme.id !== batch.template.programmeId) {
        errors.push("This template is not assigned to that programme");
      }

      const dates = (["start_date", "end_date"] as const).map((key) => {
        const label = key === "start_date" ? "Start" : "End";
        const value = read(key);
        const parsed = value === "" ? null : parseDate(value);
        if (!parsed) errors.push(value === "" ? `${label} date is missing` : `Invalid ${label.toLowerCase()} date "${value}"`);
        return parsed;
      });
      if (dates[0] && dates[1] && dates[1] < dates[0]) errors.push("End date is before start date");

      const customFields: Record<string, string> = {};
      for (const column of columns.slice(BASE_COLUMNS.length)) {
        const value = String(read(column.key)).trim();
        if (column.required && !value) errors.push(`${column.label} is missing`);
        if (value.length > 200) errors.push(`${column.label} is too long`);
        customFields[column.key] = value;
      }

      const data = {
        labId: batch.labId,
        templateId: batch.templateId,
        programmeId: programme?.id ?? "",
        studentName: name.normalize("NFC").replace(/\s+/g, " "),
        studentEmail: String(read("student_email")).trim().toLowerCase(),
        startDate: dates[0] ?? "",
        endDate: dates[1] ?? "",
        customFields,
      };
      if (name) {
        const checked = issueSchema.safeParse(data);
        if (!checked.success) {
          for (const issue of checked.error.issues) {
            if (issue.path[0] === "studentName" || issue.path[0] === "studentEmail") errors.push(issue.message);
          }
        }
      }
      if (options.requireEmail && !data.studentEmail) errors.push("Email is required for email delivery");

      let status: "VALID" | "INVALID" | "DUPLICATE" = errors.length ? "INVALID" : "VALID";
      if (status === "VALID") {
        const key = duplicateKey(data);
        const first = seen.get(key);
        if (first !== undefined) errors.push(`Same details as row ${first}`);
        else seen.set(key, row.rowNumber);
        if (existing.has(key)) errors.push("A certificate with these details was already issued");
        if (errors.length) status = "DUPLICATE";
      }
      counts[status]++;
      await db.batchRow.update({ where: { id: row.id }, data: { status, errors, data } });
    }
    await db.batch.update({
      where: { id },
      data: { status: "READY", mapping, validRows: counts.VALID, invalidRows: counts.INVALID, duplicateRows: counts.DUPLICATE },
    });
  } catch (error) {
    await db.batch.updateMany({ where: { id, status: "VALIDATING" }, data: { status: "UPLOADED" } });
    throw error;
  }
  return getBatch(actor, id);
}

async function enqueueRows(batchId: string) {
  const rows = await db.batchRow.findMany({ where: { batchId, status: "QUEUED" }, select: { id: true } });
  // Job ids are unique per enqueue so a retry is never swallowed by a job that is still finishing.
  // Running a row twice is safe: its idempotency key allows only one certificate.
  const stamp = Date.now();
  await queue(BATCH_QUEUE).addBulk(rows.map((r) => ({ name: "generate", data: { rowId: r.id }, opts: { jobId: `${r.id}-${stamp}` } })));
}

/** Re-queues work that was waiting when a worker or Redis stopped. Safe to repeat. */
export async function recoverBatches() {
  const batches = await db.batch.findMany({ where: { status: "PROCESSING" }, select: { id: true } });
  for (const batch of batches) {
    await enqueueRows(batch.id);
    await refreshBatch(batch.id);
  }
}

export async function confirmBatch(actor: Actor, id: string, options: { includeDuplicates: boolean; sendEmail: boolean; qr?: boolean }) {
  const batch = await getBatch(actor, id);
  if (batch.createdById !== actor.id) throw badRequest("Only the person who uploaded this file can confirm it");
  requireLabAccess(actor, batch.labId);
  if (batch.template.status !== "ACTIVE") {
    throw conflict("The template is no longer active. Upload the file again with the current template.");
  }
  const qrEnabled = await resolveQr(actor, batch.template, layoutSchema.parse(batch.template.layout), options.qr);
  const statuses: RowStatus[] = options.includeDuplicates ? ["VALID", "DUPLICATE"] : ["VALID"];
  await db.$transaction(async (tx) => {
    const claimed = await tx.batch.updateMany({
      where: { id, status: "READY" },
      data: { status: "PROCESSING", confirmedAt: new Date(), sendEmail: options.sendEmail, qrEnabled },
    });
    if (!claimed.count) throw conflict("This batch is not ready or was already confirmed");
    const queued = await tx.batchRow.updateMany({ where: { batchId: id, status: { in: statuses } }, data: { status: "QUEUED" } });
    if (!queued.count) throw badRequest("There are no rows to generate");
    await audit(
      {
        actorId: actor.id,
        action: "BATCH_CONFIRMED",
        entity: "Batch",
        entityId: id,
        labId: batch.labId,
        metadata: { rows: queued.count, ...options, qr: qrEnabled },
      },
      tx,
    );
  });
  await enqueueRows(id);
}

export async function refreshBatch(batchId: string) {
  const groups = await db.batchRow.groupBy({ by: ["status"], where: { batchId }, _count: true });
  const count = (s: RowStatus) => groups.find((g) => g.status === s)?._count ?? 0;
  const issuedRows = count("ISSUED");
  const failedRows = count("FAILED");
  const done = count("QUEUED") === 0;
  const hasProblems = failedRows || count("INVALID") || count("DUPLICATE");
  await db.batch.updateMany({
    where: { id: batchId, status: "PROCESSING" },
    data: {
      issuedRows,
      failedRows,
      ...(done
        ? { completedAt: new Date(), status: issuedRows === 0 ? "FAILED" : hasProblems ? "COMPLETED_WITH_ERRORS" : "COMPLETED" }
        : {}),
    },
  });
}

/** Worker entry point for one row. Throws only for errors worth retrying. */
export async function processRow(rowId: string, finalAttempt: boolean) {
  const row = await db.batchRow.findUnique({ where: { id: rowId }, include: { batch: true } });
  if (!row || row.status !== "QUEUED" || row.batch.status !== "PROCESSING") return;
  try {
    const actor = await actorForUser(row.batch.createdById);
    if (!actor) throw new AppError(403, "FORBIDDEN", "The account that started this batch is not active");
    const input = { ...(row.data as object), qr: row.batch.qrEnabled ?? undefined };
    const certificate = await issueCertificate(actor, input, {
      idempotencyKey: row.idempotencyKey,
      batchId: row.batchId,
      sendEmail: row.batch.sendEmail,
    });
    await db.batchRow.update({ where: { id: rowId }, data: { status: "ISSUED", certificateId: certificate.id, errors: [] } });
  } catch (error) {
    const known = error instanceof AppError || error instanceof z.ZodError;
    const transient = error instanceof AppError && (error.status === 500 || error.status === 503 || error.code === "IN_PROGRESS");
    if ((!known || transient) && !finalAttempt) throw error;
    const message = error instanceof z.ZodError ? error.issues[0].message : known ? (error as Error).message : "Generation failed";
    log("warn", "batch_row_failed", { rowId, batchId: row.batchId });
    await db.batchRow.updateMany({ where: { id: rowId, status: "QUEUED" }, data: { status: "FAILED", errors: [message] } });
  }
  await refreshBatch(row.batchId);
}

export async function retryFailed(actor: Actor, id: string) {
  const batch = await getBatch(actor, id);
  requireLabAccess(actor, batch.labId);
  if (!["COMPLETED_WITH_ERRORS", "FAILED", "PROCESSING"].includes(batch.status)) throw conflict("There is nothing to retry");
  await db.$transaction(async (tx) => {
    const rows = await tx.batchRow.updateMany({ where: { batchId: id, status: "FAILED" }, data: { status: "QUEUED", errors: [] } });
    if (!rows.count) throw conflict("There are no failed rows");
    await tx.batch.update({ where: { id }, data: { status: "PROCESSING", completedAt: null, failedRows: 0 } });
    await audit(
      { actorId: actor.id, action: "BATCH_RETRIED", entity: "Batch", entityId: id, labId: batch.labId, metadata: { rows: rows.count } },
      tx,
    );
  });
  await enqueueRows(id);
}

export async function cancelBatch(actor: Actor, id: string) {
  const batch = await getBatch(actor, id);
  requireLabAccess(actor, batch.labId);
  const updated = await db.batch.updateMany({
    where: { id, status: { in: ["UPLOADED", "READY", "PROCESSING"] } },
    data: { status: "CANCELLED", completedAt: new Date() },
  });
  if (!updated.count) throw conflict("This batch cannot be cancelled");
  await db.batchRow.updateMany({ where: { batchId: id, status: "QUEUED" }, data: { status: "SKIPPED" } });
  const issuedRows = await db.batchRow.count({ where: { batchId: id, status: "ISSUED" } });
  await db.batch.update({ where: { id }, data: { issuedRows } });
  await audit({ actorId: actor.id, action: "BATCH_CANCELLED", entity: "Batch", entityId: id, labId: batch.labId });
}

/** Every valid PDF of the batch in one file, so it can be printed in one go. */
export async function batchPrintPdf(actor: Actor, id: string) {
  const batch = await getBatch(actor, id);
  const certificates = await db.certificate.findMany({
    where: { batchId: id, status: "ISSUED" },
    select: { fileKey: true },
    orderBy: { batchRow: { rowNumber: "asc" } },
  });
  if (!certificates.length) throw badRequest("This batch has no issued certificates to print");
  const merged = await PDFDocument.create();
  for (const c of certificates) {
    const source = await PDFDocument.load(await storage().get(c.fileKey!));
    for (const page of await merged.copyPages(source, source.getPageIndices())) merged.addPage(page);
  }
  await audit({
    actorId: actor.id,
    action: "BATCH_DOWNLOADED",
    entity: "Batch",
    entityId: id,
    labId: batch.labId,
    metadata: { files: certificates.length, format: "print" },
  });
  return { body: Buffer.from(await merged.save()), fileName: `batch-${id.slice(0, 8)}.pdf` };
}

/** Queues one email for each valid certificate in the batch that has an address. */
export async function emailBatch(actor: Actor, id: string) {
  const batch = await getBatch(actor, id);
  requireLabAccess(actor, batch.labId);
  const certificates = await db.certificate.findMany({ where: { batchId: id, status: "ISSUED", studentEmail: { not: null } } });
  const recipients = certificates.filter((c) => c.studentEmail);
  if (!recipients.length) throw badRequest("No certificate in this batch has an email address");
  for (const certificate of recipients) await queueCertificateEmail(actor, certificate);
  return { queued: recipients.length };
}

/** Streams a ZIP of currently valid PDFs, reading one file at a time. */
export async function batchZip(actor: Actor, id: string) {
  const batch = await getBatch(actor, id);
  const certificates = await db.certificate.findMany({
    where: { batchId: id, status: "ISSUED" },
    select: { fileKey: true, certificateNumber: true, studentName: true },
    orderBy: { certificateNumber: "asc" },
  });
  if (!certificates.length) throw badRequest("This batch has no issued certificates to download");
  await audit({
    actorId: actor.id,
    action: "BATCH_DOWNLOADED",
    entity: "Batch",
    entityId: id,
    labId: batch.labId,
    metadata: { files: certificates.length },
  });
  const zip = archiver("zip", { store: true });
  const output = new PassThrough();
  zip.pipe(output);
  void (async () => {
    for (const c of certificates) {
      const source = await storage().stream(c.fileKey!);
      await new Promise<void>((resolve, reject) => {
        const done = () => {
          zip.off("error", fail);
          resolve();
        };
        const fail = (error: Error) => {
          zip.off("entry", done);
          reject(error);
        };
        zip.once("entry", done);
        zip.once("error", fail);
        source.once("error", fail);
        zip.append(source, { name: downloadName(c) });
      });
    }
    await zip.finalize();
  })().catch((error) => {
    log("error", "zip_failed", { batchId: id, error: error.message });
    output.destroy(error);
  });
  return { stream: output, fileName: `batch-${id.slice(0, 8)}.zip` };
}

export async function batchReport(actor: Actor, id: string, options: { format: "csv" | "xlsx"; failuresOnly: boolean }) {
  const batch = await getBatch(actor, id);
  const rows = await db.batchRow.findMany({ where: { batchId: id }, include: { certificate: true }, orderBy: { rowNumber: "asc" } });
  const selected = options.failuresOnly ? rows.filter((r) => ["INVALID", "DUPLICATE", "FAILED", "SKIPPED"].includes(r.status)) : rows;
  const table: unknown[][] = [
    ["Row", "Student name", "Result", "Certificate number", "Certificate status", "Reason"],
    ...selected.map((r) => [
      r.rowNumber,
      (r.data as { studentName?: string } | null)?.studentName ?? "",
      r.status,
      r.certificate?.certificateNumber ?? "",
      r.certificate?.status ?? "",
      (r.errors as string[]).join("; "),
    ]),
  ];
  if (!options.failuresOnly) {
    table.push(
      [],
      ["Batch summary"],
      ["File", batch.fileName],
      ["Status", batch.status],
      ["Total rows", batch.totalRows],
      ["Issued", batch.issuedRows],
      ["Failed", batch.failedRows],
      ["Invalid", batch.invalidRows],
      ["Duplicates", batch.duplicateRows],
    );
  }
  const name = `batch-${id.slice(0, 8)}-${options.failuresOnly ? "failures" : "results"}.${options.format}`;
  return options.format === "xlsx"
    ? { body: await toXlsx(table), fileName: name, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }
    : { body: Buffer.from(toCsv(table)), fileName: name, type: "text/csv; charset=utf-8" };
}

export async function sampleSheet(format: "csv" | "xlsx", templateId?: string) {
  const columns = templateId ? await batchColumns(templateId) : BASE_COLUMNS;
  const header = columns.map((c) => c.key);
  const pad = (values: string[]) => [...values, ...header.slice(values.length).map(() => "")];
  const table = [
    header,
    pad(["Example Student", "student@example.edu", "Summer Internship", "2026-05-18", "2026-07-31"]),
    pad(["Another Student", "", "Winter Internship", "2026-12-01", "2027-01-15"]),
  ];
  return format === "xlsx" ? toXlsx(table, "Students") : Buffer.from(toCsv(table));
}
