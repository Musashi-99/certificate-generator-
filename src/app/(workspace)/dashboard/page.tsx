import { FilePlus2, FileStack, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { CertificateTable } from "@/components/certificate-table";
import { BarCard } from "@/components/charts";
import { EmptyState, MetricCard, PageHeader, StatusBadge } from "@/components/ui";
import { env } from "@/lib/env";
import { dashboard } from "@/server/services/stats";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor();
  const data = await dashboard(actor);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: env.timezone }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader title={`${greeting}, ${actor.name}`} description="Certificate activity from your records.">
        <Link className="btn btn-primary" href="/issue">
          <FilePlus2 aria-hidden className="size-4" />
          Issue Certificate
        </Link>
        <Link className="btn btn-primary" href="/bulk">
          <FileStack aria-hidden className="size-4" />
          Bulk Generate
        </Link>
        <Link className="btn" href="/verify">
          <ShieldCheck aria-hidden className="size-4" />
          Verify Certificate
        </Link>
      </PageHeader>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Issued this month" value={data.thisMonth} />
        <MetricCard label="Total certificates issued" value={data.total} href="/certificates?status=ISSUED" />
        <MetricCard label="Batches processing" value={data.processing} href="/batches" />
        <MetricCard label="Failed, needing attention" value={data.attention} href="/batches" />
      </div>
      {data.admin && (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <MetricCard label="Active laboratories" value={data.admin.activeLabs} />
          <MetricCard label="Active professors" value={data.admin.activeProfessors} />
          <MetricCard label="Active templates" value={data.admin.activeTemplates} />
        </div>
      )}

      <div className="mb-4 grid gap-4 xl:grid-cols-3">
        <BarCard title="Issuance, last 6 months" data={data.trend} />
        <BarCard title="Certificates by programme" data={data.byProgramme} horizontal />
        {data.admin && <BarCard title="Certificates by laboratory" data={data.byLab} horizontal />}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <h3 className="mb-3">Recent certificate activity</h3>
          <CertificateTable rows={data.recent} />
        </section>
        <section className="card">
          <h3 className="mb-3">Recent batches</h3>
          {!data.batches.length && <EmptyState title="No batches yet" />}
          <ul className="space-y-3">
            {data.batches.map((b) => (
              <li key={b.id}>
                <div className="flex justify-between gap-2">
                  <Link href={`/batches/${b.id}`} className="truncate font-semibold">
                    {b.fileName}
                  </Link>
                  <StatusBadge status={b.status} />
                </div>
                <p className="help">
                  {b.lab.name} · {b.issuedRows} issued, {b.failedRows} failed of {b.totalRows}
                </p>
              </li>
            ))}
          </ul>
        </section>
        {data.admin && (
          <section className="card xl:col-span-3">
            <h3 className="mb-3">Recent audit activity</h3>
            {!data.admin.audit.length ? (
              <EmptyState title="No activity yet" />
            ) : (
              <ul className="space-y-1">
                {data.admin.audit.map((a) => (
                  <li key={a.id} className="flex justify-between gap-3 border-b border-border py-1">
                    <span>
                      {a.action.replace(/_/g, " ").toLowerCase()} · {a.entity}
                    </span>
                    <time className="text-ink-muted" dateTime={a.createdAt.toISOString()}>
                      {a.createdAt.toLocaleString("en-GB", { timeZone: env.timezone })}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
