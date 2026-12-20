import { randomUUID } from "node:crypto";
import type { Template } from "@prisma/client";
import { env } from "@/lib/env";
import { today } from "@/lib/dates";
import { verificationUrl } from "@/lib/certificate-number";
import { type Layout, inputFields, layoutErrors, layoutSchema } from "@/lib/layout";
import { audit } from "../audit";
import { type Actor, isSuper, labScope, requireLabAccess, requireLabAdmin } from "../authz";
import { db } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { type Asset, renderHtmlTemplate } from "../pdf/html";
import { pdfToPng } from "../pdf/raster";
import { renderCertificate } from "../pdf/render";
import { detectType, toBackground } from "../pdf/template-source";
import { withQr } from "../qr";
import { getSettings } from "../settings";
import { storage } from "../storage";

const CONTENT_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  svg: "image/svg+xml",
  html: "application/octet-stream",
};
type AssetReference = { name: string; key: string };

export async function getTemplate(actor: Actor, id: string): Promise<Template> {
  const template = await db.template.findUnique({ where: { id } });
  if (!template) throw notFound("Template");
  requireLabAccess(actor, template.labId);
  if (actor.role === "PROFESSOR" && template.status !== "ACTIVE") throw forbidden("This template is not available");
  return template;
}

export function listTemplates(
  actor: Actor,
  filter: { labId?: string; programmeId?: string; status?: "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED" } = {},
) {
  return db.template.findMany({
    where: {
      AND: [labScope(actor), filter.labId ? { labId: filter.labId } : {}, filter.programmeId ? { programmeId: filter.programmeId } : {}],
      status: actor.role === "PROFESSOR" ? "ACTIVE" : filter.status,
    },
    include: { lab: true, programme: true },
    orderBy: [{ updatedAt: "desc" }],
  });
}

export async function versionHistory(actor: Actor, id: string) {
  const template = await getTemplate(actor, id);
  return db.template.findMany({ where: { familyId: template.familyId }, orderBy: { version: "desc" } });
}

/** `replaces` adds the file as the next draft version of an existing template. */
export async function uploadTemplate(
  actor: Actor,
  input: { labId: string; name: string; buffer: Buffer; assets?: Asset[]; replaces?: string },
) {
  const previous = input.replaces ? await getTemplate(actor, input.replaces) : null;
  if (previous) input = { ...input, labId: previous.labId, name: input.name.trim() || previous.name };
  requireLabAdmin(actor, input.labId);
  const lab = await db.lab.findUnique({ where: { id: input.labId } });
  if (!lab) throw notFound("Laboratory");
  const name = input.name.trim();
  if (!name || name.length > 100) throw badRequest("Enter a template name of up to 100 characters");
  const familyId = previous?.familyId ?? randomUUID();
  const latest = previous && (await db.template.findFirst({ where: { familyId }, orderBy: { version: "desc" } }));
  const version = latest ? latest.version + 1 : 1;

  const isHtml = detectType(input.buffer) === "html";
  if (!isHtml && input.assets?.length) throw badRequest("Asset files can only accompany an HTML template");
  // An HTML revision keeps the earlier assets unless a file of the same name is supplied.
  const assets = new Map<string, Buffer>();
  if (isHtml && previous) {
    for (const a of previous.assetReferences as AssetReference[]) assets.set(a.name, await storage().get(a.key));
  }
  for (const a of input.assets ?? []) assets.set(a.name, a.buffer);
  const html = isHtml
    ? await renderHtmlTemplate(
        input.buffer,
        [...assets].map(([name, buffer]) => ({ name, buffer })),
      )
    : null;
  const page = await toBackground(html ? html.pdf : input.buffer);
  const { background, width, height } = page;
  const type = html ? "html" : page.type;

  let layout: Layout = { fields: html?.fields ?? [] };
  if (!html && previous) layout = layoutSchema.parse(previous.layout);
  const problems = layoutErrors(layout, page);
  if (problems.length) throw badRequest(problems.join("; "), problems);

  const base = `templates/${lab.id}/${familyId}/v${version}-${randomUUID().slice(0, 8)}`;
  const assetReferences: AssetReference[] = [];
  for (const [name, buffer] of assets) {
    const key = `${base}/assets/${name}`;
    await storage().put(key, buffer, "application/octet-stream");
    assetReferences.push({ name, key });
  }
  await storage().put(`${base}/source.${type}`, input.buffer, CONTENT_TYPES[type]);
  await storage().put(`${base}/background.pdf`, background, "application/pdf");

  const template = await db.template.create({
    data: {
      familyId,
      version,
      labId: lab.id,
      programmeId: previous?.programmeId,
      qrEnabled: previous?.qrEnabled,
      assetReferences,
      name,
      sourceType: type,
      sourceKey: `${base}/source.${type}`,
      backgroundKey: `${base}/background.pdf`,
      pageWidth: width,
      pageHeight: height,
      layout,
      createdById: actor.id,
    },
  });
  await audit({
    actorId: actor.id,
    action: "TEMPLATE_UPLOADED",
    entity: "Template",
    entityId: template.id,
    labId: lab.id,
    metadata: { name, type },
  });
  return template;
}

export async function saveDraft(actor: Actor, id: string, input: { name?: string; layout: unknown }) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  if (template.status !== "DRAFT") throw conflict("Only draft versions can be edited. Create a new version first.");
  const layout = layoutSchema.parse(input.layout);
  const errors = layoutErrors(layout, { width: template.pageWidth, height: template.pageHeight });
  if (errors.length) throw badRequest(errors.join("; "), errors);
  const updated = await db.template.updateMany({
    where: { id, status: "DRAFT" },
    data: { layout, name: input.name?.trim() || template.name },
  });
  if (!updated.count) throw conflict("This version is no longer a draft");
  await audit({
    actorId: actor.id,
    action: "TEMPLATE_EDITED",
    entity: "Template",
    entityId: id,
    labId: template.labId,
    metadata: { fields: layout.fields.length },
  });
  return db.template.findUniqueOrThrow({ where: { id } });
}

/** New version of the same template (draft), or a separate copy when `duplicate` is set. */
export async function copyTemplate(actor: Actor, id: string, duplicate: boolean) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  const latest = await db.template.findFirst({ where: { familyId: template.familyId }, orderBy: { version: "desc" } });
  if (!duplicate && latest?.status === "DRAFT") return latest;
  const { id: _id, createdAt: _c, updatedAt: _u, approvedAt: _a, approvedById: _b, ...rest } = template;
  const copy = await db.template.create({
    data: {
      ...rest,
      layout: rest.layout ?? { fields: [] },
      assetReferences: rest.assetReferences ?? [],
      familyId: duplicate ? randomUUID() : template.familyId,
      version: duplicate ? 1 : latest!.version + 1,
      name: duplicate ? `${template.name} (copy)`.slice(0, 100) : template.name,
      status: "DRAFT",
      createdById: actor.id,
    },
  });
  await audit({
    actorId: actor.id,
    action: duplicate ? "TEMPLATE_DUPLICATED" : "TEMPLATE_VERSIONED",
    entity: "Template",
    entityId: copy.id,
    labId: copy.labId,
    metadata: { from: id },
  });
  return copy;
}

export async function activateTemplate(actor: Actor, id: string, institutionApproved: boolean) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  if (!institutionApproved) throw badRequest("Confirm that the institution has approved this artwork and wording");
  if (template.status === "ACTIVE") return template;
  const errors = layoutErrors(
    layoutSchema.parse(template.layout),
    { width: template.pageWidth, height: template.pageHeight },
    true,
    template.qrEnabled === true,
  );
  if (errors.length) throw badRequest(errors.join("; "), errors);
  await db.$transaction(async (tx) => {
    await tx.template.updateMany({ where: { familyId: template.familyId, status: "ACTIVE" }, data: { status: "ARCHIVED" } });
    await tx.template.update({ where: { id }, data: { status: "ACTIVE", approvedById: actor.id, approvedAt: new Date() } });
    await audit(
      {
        actorId: actor.id,
        action: "TEMPLATE_ACTIVATED",
        entity: "Template",
        entityId: id,
        labId: template.labId,
        metadata: { version: template.version, institutionApprovalConfirmed: true },
      },
      tx,
    );
  });
  return db.template.findUniqueOrThrow({ where: { id } });
}

export async function archiveTemplate(actor: Actor, id: string) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  await db.template.update({ where: { id }, data: { status: "ARCHIVED" } });
  await audit({ actorId: actor.id, action: "TEMPLATE_ARCHIVED", entity: "Template", entityId: id, labId: template.labId });
}

export async function deactivateTemplate(actor: Actor, id: string) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  const updated = await db.template.updateMany({ where: { id, status: "ACTIVE" }, data: { status: "INACTIVE" } });
  if (!updated.count) throw conflict("Only an active template can be deactivated");
  await audit({ actorId: actor.id, action: "TEMPLATE_DEACTIVATED", entity: "Template", entityId: id, labId: template.labId });
}

/**
 * Programme assignment and QR setting apply to every version of the template. They only affect
 * future issuance: certificates keep their own record of what was printed.
 */
export async function setTemplateOptions(actor: Actor, id: string, input: { programmeId: string | null; qrEnabled: boolean | null }) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  if (input.programmeId) {
    const programme = await db.programme.findUnique({ where: { id: input.programmeId } });
    if (!programme || programme.labId !== template.labId) throw badRequest("The programme is not in this laboratory");
  }
  if (input.qrEnabled) {
    const active = await db.template.findMany({ where: { familyId: template.familyId, status: "ACTIVE" } });
    if (active.some((t) => !layoutSchema.parse(t.layout).fields.some((f) => f.key === "qr_code"))) {
      throw badRequest("The active version has no QR code position. Add one in a new version first.");
    }
  }
  await db.template.updateMany({ where: { familyId: template.familyId }, data: input });
  await audit({
    actorId: actor.id,
    action: "TEMPLATE_OPTIONS_CHANGED",
    entity: "Template",
    entityId: id,
    labId: template.labId,
    metadata: input,
  });
}

/** The uploaded source file, or one of its assets. */
export async function templateSource(actor: Actor, id: string, asset?: string) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  if (!asset) return { name: `template.${template.sourceType}`, body: await storage().get(template.sourceKey) };
  const found = (template.assetReferences as AssetReference[]).find((a) => a.name === asset);
  if (!found) throw notFound("Asset");
  return { name: found.name, body: await storage().get(found.key) };
}

export async function templateBackgroundPng(actor: Actor, id: string, scale = 1.5) {
  const template = await getTemplate(actor, id);
  return pdfToPng(await storage().get(template.backgroundKey), scale);
}

export function sampleValues(layout: Layout, overrides: Record<string, string> = {}) {
  const date = today(env.timezone);
  const values: Record<string, string> = {
    recipient_name: "Priyadarshini Venkataraghavan Chattopadhyay",
    certificate_number: "PREVIEW-ONLY",
    programme_name: "Summer Internship",
    laboratory_name: "Sample Laboratory",
    start_date: "2026-05-18",
    end_date: "2026-07-31",
    issue_date: date,
  };
  for (const f of inputFields(layout)) values[f.key] ||= f.label;
  return { ...values, ...overrides };
}

/** Watermarked preview of an unsaved or saved layout. Never creates a certificate. */
export async function previewTemplate(actor: Actor, id: string, layoutInput: unknown, values: Record<string, string> = {}) {
  const template = await getTemplate(actor, id);
  requireLabAdmin(actor, template.labId);
  const layout = layoutSchema.parse(layoutInput ?? template.layout);
  const errors = layoutErrors(layout, { width: template.pageWidth, height: template.pageHeight });
  if (errors.length) throw badRequest(errors.join("; "), errors);
  return renderCertificate({
    background: await storage().get(template.backgroundKey),
    layout: withQr(layout, template.qrEnabled ?? (await getSettings()).qrDefault),
    values: sampleValues(layout, values),
    verifyUrl: verificationUrl(env.baseUrl, "PREVIEW"),
    title: "Preview",
    watermark: true,
  });
}

export const canManageTemplates = (actor: Actor) => isSuper(actor) || actor.role === "LAB_ADMIN";
