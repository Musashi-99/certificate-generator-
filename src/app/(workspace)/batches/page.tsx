import Link from "next/link";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { env } from "@/lib/env";
import { listBatches } from "@/server/services/batches";
import { pageActor } from "@/server/session";

export default async function Page() {
  const batches = await listBatches(await pageActor(), 100);
  return (
    <>
      <PageHeader title="Batches">
        <Link className="btn btn-primary" href="/bulk">
          Bulk Generate
        </Link>
      </PageHeader>
      <section className="card">
        {!batches.length ? (
          <EmptyState title="No batches yet">Upload a spreadsheet to start one.</EmptyState>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
            <table className="table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Laboratory</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th>Rows</th>
                  <th>Issued</th>
                  <th>Failed</th>
                  <th>Invalid</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <Link href={`/batches/${b.id}`}>{b.fileName}</Link>
                    </td>
                    <td>{b.lab.name}</td>
                    <td>{b.createdAt.toLocaleString("en-GB", { timeZone: env.timezone })}</td>
                    <td>
                      <StatusBadge status={b.status} />
                    </td>
                    <td>{b.totalRows}</td>
                    <td>{b.issuedRows}</td>
                    <td>{b.failedRows}</td>
                    <td>{b.invalidRows}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
