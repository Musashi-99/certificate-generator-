import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { CopyLinkButton } from "@/components/copy-link-button";
import { RevokeButton } from "@/components/revoke-button";
import { PageHeader, StatusBadge } from "@/components/ui";
import { fromDbDate } from "@/lib/dates";
import { env } from "@/lib/env";
import { getCertificate } from "@/server/services/certificates";
import { orDeny, pageActor } from "@/server/session";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor();
  const { id } = await params;
  const { certificate: c, issuedBy, revokedBy, history, canRevoke, verificationUrl } = await orDeny(getCertificate(actor, id));
  const hasFile = Boolean(c.fileKey) && (c.status === "ISSUED" || c.status === "REVOKED");
  const when = (d: Date | null) => d?.toLocaleString("en-GB", { timeZone: env.timezone }) ?? "-";
  const details: [string, React.ReactNode][] = [
    ["Student", c.studentName],
    ["Email", c.studentEmail ?? "-"],
    ["Laboratory", c.lab.name],
    ["Programme", c.programmeName],
    ["Dates", `${fromDbDate(c.startDate)} to ${fromDbDate(c.endDate)}`],
    ["Issue date", fromDbDate(c.issueDate)],
    ["Template", `${c.template.name} (version ${c.templateVersion})`],
    ["Issued by", issuedBy],
    ["Issued at", when(c.issuedAt)],
    ["QR code on PDF", c.qrEnabled ? "Yes" : "No"],
    [
      "Verification link",
      <span key="v" className="mono break-all">
        {c.status === "ISSUED" || c.status === "REVOKED" ? verificationUrl : "-"}
      </span>,
    ],
    ...Object.entries(c.customFields as Record<string, string>).map(([k, v]) => [k.replace(/_/g, " "), v || "-"] as [string, string]),
    [
      "SHA-256 (integrity check, not a signature)",
      <span key="h" className="mono break-all">
        {c.sha256 ?? "-"}
      </span>,
    ],
  ];
  if (c.status === "REVOKED") details.push(["Revoked by", revokedBy], ["Revoked at", when(c.revokedAt)], ["Reason", c.revocationReason]);

  return (
    <>
      <PageHeader title={c.certificateNumber} description={c.studentName}>
        <StatusBadge status={c.status} />
        {hasFile && (
          <a className="btn btn-primary" href={`/api/certificates/${c.id}/download`}>
            Download PDF
          </a>
        )}
        {(c.status === "ISSUED" || c.status === "REVOKED") && (
          <Link className="btn" href={`/verify/${c.certificateNumber}`}>
            Public verification
          </Link>
        )}
        {(c.status === "ISSUED" || c.status === "REVOKED") && (
          <CopyLinkButton url={verificationUrl} label="Copy Verification Link" className="btn" />
        )}
        {c.status === "ISSUED" && c.studentEmail && env.emailEnabled && (
          <ActionButton url={`/api/certificates/${c.id}/email`} label="Send by email" className="btn" success="Email queued" />
        )}
        {canRevoke && <RevokeButton id={c.id} number={c.certificateNumber} />}
      </PageHeader>
      {c.status === "FAILED" && (
        <p className="alert alert-error mb-4">Generation failed: {c.failureReason}. This certificate is not valid.</p>
      )}
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <h3 className="mb-3">Details</h3>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {details.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-ink-muted capitalize">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card">
          <h3 className="mb-3">History</h3>
          <ol className="space-y-2">
            {history.map((h) => (
              <li key={h.id} className="border-l-2 border-primary pl-3">
                <p className="font-semibold capitalize">{h.action.replace(/_/g, " ").toLowerCase()}</p>
                <p className="help">{when(h.createdAt)}</p>
              </li>
            ))}
          </ol>
          {c.emails.length > 0 && (
            <>
              <h3 className="mt-4 mb-2">Email delivery</h3>
              {c.emails.map((e) => (
                <p key={e.id} className="flex justify-between gap-2">
                  <span className="truncate">{e.to}</span>
                  <StatusBadge status={e.status} />
                </p>
              ))}
            </>
          )}
        </section>
        {hasFile && (
          <section className="card xl:col-span-3">
            <h3 className="mb-3">PDF preview</h3>
            <iframe
              title="Certificate PDF"
              className="h-[600px] w-full rounded-lg border border-border"
              src={`/api/certificates/${c.id}/download?inline=1`}
            />
          </section>
        )}
      </div>
    </>
  );
}
