import { CERTIFICATE_NUMBER_PATTERN } from "@/lib/certificate-number";
import { fromDbDate } from "@/lib/dates";
import { db } from "../db";
import { log } from "../log";
import { getSettings } from "../settings";

export type Verification =
  | { result: "NOT_FOUND" | "NOT_VALID" | "UNAVAILABLE" }
  | {
      result: "VALID" | "REVOKED";
      certificateNumber: string;
      studentName: string;
      laboratory: string;
      programme: string;
      startDate?: string;
      endDate?: string;
      issueDate: string;
      institution: string;
      revokedOn?: string;
    };

/** Public lookup. Only the fields listed in the Verification type ever leave the server. */
export async function verifyCertificate(input: string): Promise<Verification> {
  const number = input.trim().toUpperCase();
  if (!CERTIFICATE_NUMBER_PATTERN.test(number)) return { result: "NOT_FOUND" };
  try {
    const c = await db.certificate.findUnique({ where: { certificateNumber: number }, include: { lab: true } });
    const found = !c ? "NOT_FOUND" : c.status === "ISSUED" ? "VALID" : c.status === "REVOKED" ? "REVOKED" : "NOT_VALID";
    // Activity logging must never break verification.
    await db.verificationEvent
      .create({ data: { certificateNumber: number, labId: c?.labId, result: found } })
      .catch((error) => log("warn", "verification_log_failed", { error: (error as Error).message }));
    if (!c) return { result: "NOT_FOUND" };
    if (c.status !== "ISSUED" && c.status !== "REVOKED") return { result: "NOT_VALID" };
    const settings = await getSettings();
    return {
      result: c.status === "ISSUED" ? "VALID" : "REVOKED",
      certificateNumber: c.certificateNumber,
      studentName: c.studentName,
      laboratory: c.lab.name,
      programme: c.programmeName,
      ...(settings.showDatesPublicly ? { startDate: fromDbDate(c.startDate), endDate: fromDbDate(c.endDate) } : {}),
      issueDate: fromDbDate(c.issueDate),
      institution: settings.institutionName,
      ...(c.revokedAt ? { revokedOn: fromDbDate(c.revokedAt) } : {}),
    };
  } catch (error) {
    log("error", "verification_unavailable", { error: (error as Error).message });
    return { result: "UNAVAILABLE" };
  }
}
