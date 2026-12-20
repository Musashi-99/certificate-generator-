import { BarCard } from "@/components/charts";
import { MetricCard, PageHeader } from "@/components/ui";
import { certificateScope } from "@/server/authz";
import { db } from "@/server/db";
import { dashboard } from "@/server/services/stats";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const [data, statuses] = await Promise.all([
    dashboard(actor),
    db.certificate.groupBy({ by: ["status"], where: certificateScope(actor), _count: { _all: true } }),
  ]);
  const count = (s: string) => statuses.find((x) => x.status === s)?._count._all ?? 0;
  return (
    <>
      <PageHeader title="Reports and exports">
        <a className="btn" href="/api/reports/certificates?format=csv">
          All certificates (CSV)
        </a>
        <a className="btn" href="/api/reports/certificates?format=xlsx">
          All certificates (XLSX)
        </a>
      </PageHeader>
      <div className="mb-4 grid gap-4 sm:grid-cols-4">
        <MetricCard label="Issued" value={count("ISSUED")} />
        <MetricCard label="Revoked" value={count("REVOKED")} />
        <MetricCard label="Failed" value={count("FAILED")} />
        <MetricCard label="Pending" value={count("PENDING")} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <BarCard title="Issuance, last 6 months" data={data.trend} />
        <BarCard title="Certificates by laboratory" data={data.byLab} horizontal />
        <BarCard title="Certificates by programme" data={data.byProgramme} horizontal />
      </div>
    </>
  );
}
