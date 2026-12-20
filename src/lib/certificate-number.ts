import { randomInt } from "node:crypto";

// No 0/O or 1/I/L, so printed numbers can be typed back without confusion.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateCertificateNumber(labCode: string, year: number): string {
  let suffix = "";
  for (let i = 0; i < 8; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
  return `${labCode}-${year}-${suffix}`;
}

export const CERTIFICATE_NUMBER_PATTERN = /^[A-Z0-9]{2,8}-\d{4}-[A-Z0-9]{8}$/;

export function verificationUrl(baseUrl: string, certificateNumber: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/verify/${encodeURIComponent(certificateNumber)}`;
}
