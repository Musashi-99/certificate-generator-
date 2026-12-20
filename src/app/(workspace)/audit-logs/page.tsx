import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { env } from "@/lib/env";
import { labScope } from "@/server/authz";
import { db } from "@/server/db";
import { pageActor } from "@/server/session";

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string; action?: string }> }) {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const search = await searchParams;
  const page = Math.max(1, Number(search.page) || 1);
  const where = { ...labScope(actor), action: search.action || undefined };
  const [entries, total, actions] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where: labScope(actor), distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
  ]);
  const users = await db.user.findMany({ where: { id: { in: entries.map((e) => e.actorId ?? "") } }, select: { id: true, name: true } });
  const link = (p: number) => `/audit-logs?page=${p}${search.action ? `&action=${search.action}` : ""}`;
  return (
    <>
      <PageHeader title="Audit logs" description={`${total} entries`} />
      <form className="card mb-4 flex items-end gap-3">
        <div>
          <label className="label" htmlFor="action">
            Action
          </label>
          <select className="input" id="action" name="action" defaultValue={search.action ?? ""}>
            <option value="">All</option>
            {actions.map((a) => (
              <option key={a.action}>{a.action}</option>
            ))}
          </select>
        </div>
        <button className="btn">Filter</button>
      </form>
      <section className="card">
        {!entries.length ? (
          <EmptyState title="No entries" />
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Record</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{e.createdAt.toLocaleString("en-GB", { timeZone: env.timezone })}</td>
                    <td>{users.find((u) => u.id === e.actorId)?.name ?? "System"}</td>
                    <td>{e.action}</td>
                    <td>
                      {e.entity === "Certificate" && e.entityId ? <Link href={`/certificates/${e.entityId}`}>{e.entity}</Link> : e.entity}
                    </td>
                    <td className="mono max-w-md break-all">{JSON.stringify(e.metadata)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex justify-end gap-2">
          {page > 1 && (
            <Link className="btn btn-sm" href={link(page - 1)}>
              Newer
            </Link>
          )}
          {page * 50 < total && (
            <Link className="btn btn-sm" href={link(page + 1)}>
              Older
            </Link>
          )}
        </div>
      </section>
    </>
  );
}
