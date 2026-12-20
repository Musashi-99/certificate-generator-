import type { Certificate } from "@prisma/client";
import nodemailer from "nodemailer";
import { verificationUrl } from "@/lib/certificate-number";
import { env } from "@/lib/env";
import { audit } from "../audit";
import type { Actor } from "../authz";
import { db } from "../db";
import { badRequest } from "../errors";
import { EMAIL_QUEUE, queue } from "../queue";
import { getSettings } from "../settings";
import { storage } from "../storage";

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function transport() {
  // "json:" builds messages without sending, for development and tests.
  return env.smtpUrl === "json:" ? nodemailer.createTransport({ jsonTransport: true }) : nodemailer.createTransport(env.smtpUrl);
}

export async function sendMail(message: {
  to: string;
  subject: string;
  heading: string;
  body: string;
  link: string;
  attachments?: { filename: string; content: Buffer }[];
}) {
  const { institutionName } = await getSettings();
  return transport().sendMail({
    from: env.emailFrom,
    to: message.to,
    subject: message.subject,
    text: `${message.heading}\n\n${message.body}\n\n${message.link}\n\n${institutionName}`,
    html: `<h2>${escapeHtml(message.heading)}</h2><p>${escapeHtml(message.body)}</p><p><a href="${escapeHtml(message.link)}">${escapeHtml(message.link)}</a></p><p>${escapeHtml(institutionName)}</p>`,
    attachments: message.attachments,
  });
}

export async function queueCertificateEmail(actor: Actor, certificate: Certificate) {
  if (!env.emailEnabled) throw badRequest("Email delivery is not configured");
  if (certificate.status !== "ISSUED") throw badRequest("Only issued certificates can be emailed");
  if (!certificate.studentEmail) throw badRequest("This certificate has no email address");
  const delivery = await db.emailDelivery.create({ data: { certificateId: certificate.id, to: certificate.studentEmail } });
  await audit({
    actorId: actor.id,
    action: "CERTIFICATE_EMAIL_QUEUED",
    entity: "Certificate",
    entityId: certificate.id,
    labId: certificate.labId,
  });
  await queue(EMAIL_QUEUE).add("send", { deliveryId: delivery.id }, { jobId: delivery.id });
  return delivery;
}

export async function deliverEmail(deliveryId: string) {
  const delivery = await db.emailDelivery.findUnique({ where: { id: deliveryId }, include: { certificate: true } });
  if (!delivery || delivery.status === "SENT") return;
  const c = delivery.certificate;
  try {
    if (c.status !== "ISSUED" || !c.fileKey) throw new Error("Certificate is no longer valid");
    const info = await sendMail({
      to: delivery.to,
      subject: `Your certificate ${c.certificateNumber}`,
      heading: `Certificate for ${c.studentName}`,
      body: `Your ${c.programmeName} certificate is attached. Anyone can verify it at the link below.`,
      link: verificationUrl(env.baseUrl, c.certificateNumber),
      attachments: [{ filename: `${c.certificateNumber}.pdf`, content: await storage().get(c.fileKey) }],
    });
    await db.emailDelivery.update({
      where: { id: deliveryId },
      data: { status: "SENT", sentAt: new Date(), messageId: info.messageId, error: null },
    });
  } catch (error) {
    await db.emailDelivery.update({ where: { id: deliveryId }, data: { status: "FAILED", error: (error as Error).message.slice(0, 300) } });
    throw error;
  }
}
