import { EmptyState, MetricCard, PageHeader, StatusBadge } from "@/components/ui";
import { env } from "@/lib/env";
import { verificationActivity } from "@/server/services/stats";
import { pageActor } from "@/server/session";

export default async function Page() {
  const { totals, recent } = await verificationActivity(await pageActor("SUPER_ADMIN", "LAB_ADMIN"));
  return (
    <>
      <PageHeader title="Verification activity" description="Public lookups in the last 30 days. Visitor details are not recorded." />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Valid" value={totals.VALID ?? 0} />
        <MetricCard label="Revoked" value={totals.REVOKED ?? 0} />
        <MetricCard label="Not found" value={totals.NOT_FOUND ?? 0} />
        <MetricCard label="Not valid" value={totals.NOT_VALID ?? 0} />
      </div>
      <section className="card">
        {!recent.length ? (
          <EmptyState title="No lookups yet" />
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Certificate number</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((e) => (
                  <tr key={e.id}>
                    <td>{e.createdAt.toLocaleString("en-GB", { timeZone: env.timezone })}</td>
                    <td className="mono">{e.certificateNumber}</td>
                    <td>
                      <StatusBadge status={e.result} />
                    </td>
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
