import { AlertTriangle, CheckCircle2, SearchX, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { VerifySearch } from "@/components/verify-search";
import { clientKey, limitClient } from "@/server/http";
import { verifyCertificate, type Verification } from "@/server/services/verification";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const STATES = {
  VALID: {
    title: "Valid certificate",
    text: "This certificate was issued and is currently valid.",
    tone: "alert-success",
    Icon: CheckCircle2,
    colour: "text-success",
  },
  REVOKED: {
    title: "Certificate revoked",
    text: "This certificate has been withdrawn and is no longer valid.",
    tone: "alert-error",
    Icon: XCircle,
    colour: "text-danger",
  },
  NOT_FOUND: {
    title: "Certificate not found",
    text: "No certificate has this number. Check the number and try again.",
    tone: "",
    Icon: SearchX,
    colour: "text-ink-muted",
  },
  NOT_VALID: {
    title: "Not a valid certificate",
    text: "This certificate is pending or could not be generated, so it is not valid.",
    tone: "alert-warning",
    Icon: AlertTriangle,
    colour: "text-warning",
  },
  UNAVAILABLE: {
    title: "Temporarily unavailable",
    text: "Verification cannot be checked right now. Please try again shortly.",
    tone: "alert-warning",
    Icon: AlertTriangle,
    colour: "text-warning",
  },
} as const;

export default async function Page({ params }: { params: Promise<{ certificateNumber: string }> }) {
  const { certificateNumber } = await params;
  const number = decodeURIComponent(certificateNumber).slice(0, 40).toUpperCase();
  let result: Verification;
  try {
    await limitClient({ name: "verify", max: 30, seconds: 60 }, clientKey(new Request("http://local", { headers: await headers() })));
    result = await verifyCertificate(number);
  } catch {
    result = { result: "UNAVAILABLE" };
  }
  const state = STATES[result.result];
  const rows: [string, string | undefined][] =
    "studentName" in result
      ? [
          ["Student name", result.studentName],
          ["Certificate number", result.certificateNumber],
          ["Laboratory", result.laboratory],
          ["Programme", result.programme],
          ["Start date", result.startDate],
          ["End date", result.endDate],
          ["Issue date", result.issueDate],
          ["Issuing institution", result.institution],
          ["Revoked on", result.revokedOn],
        ]
      : [["Certificate number", number]];

  return (
    <>
      <div className="card mb-4">
        <div className={`alert ${state.tone} mb-4 flex gap-3`} role="status">
          <state.Icon aria-hidden className={`size-8 shrink-0 ${state.colour}`} />
          <div>
            <h1 className="text-xl">{state.title}</h1>
            <p>{state.text}</p>
          </div>
        </div>
        <dl className="space-y-2">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-border pb-2">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="text-right font-semibold break-all">{v}</dd>
              </div>
            ))}
        </dl>
      </div>
      <div className="card">
        <h3 className="mb-2">Verify another</h3>
        <VerifySearch />
      </div>
    </>
  );
}
