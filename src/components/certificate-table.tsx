import Link from "next/link";
import { verificationUrl } from "@/lib/certificate-number";
import { fromDbDate } from "@/lib/dates";
import { env } from "@/lib/env";
import { CopyLinkButton } from "./copy-link-button";
import { EmptyState, StatusBadge } from "./ui";

type Row = {
  id: string;
  certificateNumber: string;
  studentName: string;
  programmeName: string;
  issueDate: Date;
  status: string;
  lab: { name: string };
  issuedByName?: string;
};

export function CertificateTable({ rows }: { rows: Row[] }) {
  if (!rows.length) return <EmptyState title="No certificates found">Issued certificates will appear here.</EmptyState>;
  const withIssuer = rows.some((r) => r.issuedByName);
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
      <table className="table">
        <thead>
          <tr>
            <th>Certificate ID</th>
            <th>Student</th>
            <th>Laboratory</th>
            <th>Programme</th>
            <th>Issue date</th>
            <th>Status</th>
            {withIssuer && <th>Issued by</th>}
            <th>Verification</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="mono">
                <Link href={`/certificates/${r.id}`}>{r.certificateNumber}</Link>
              </td>
              <td>{r.studentName}</td>
              <td>{r.lab.name}</td>
              <td>{r.programmeName}</td>
              <td className="whitespace-nowrap">{fromDbDate(r.issueDate)}</td>
              <td>
                <StatusBadge status={r.status} />
              </td>
              {withIssuer && <td>{r.issuedByName}</td>}
              <td>
                {(r.status === "ISSUED" || r.status === "REVOKED") && (
                  <CopyLinkButton url={verificationUrl(env.baseUrl, r.certificateNumber)} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
