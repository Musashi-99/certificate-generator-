import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { listLabs } from "@/server/services/labs";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const labs = await listLabs(actor);
  return (
    <>
      <PageHeader title="Laboratories" />
      {actor.role === "SUPER_ADMIN" && (
        <section className="card mb-4">
          <h3 className="mb-3">New laboratory</h3>
          <ApiForm
            url="/api/labs"
            submitLabel="Create laboratory"
            inline
            fields={[
              { name: "name", label: "Name", required: true },
              {
                name: "code",
                label: "Code",
                required: true,
                help: "2-8 letters or digits. Used in certificate numbers and cannot change.",
              },
            ]}
          />
        </section>
      )}
      <section className="card">
        {!labs.length ? (
          <EmptyState title="No laboratories yet" />
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Status</th>
                  <th>Members</th>
                  <th>Templates</th>
                  <th>Certificates</th>
                </tr>
              </thead>
              <tbody>
                {labs.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link href={`/laboratories/${l.id}`}>{l.name}</Link>
                    </td>
                    <td className="mono">{l.code}</td>
                    <td>
                      <StatusBadge status={l.active ? "ACTIVE" : "ARCHIVED"} />
                    </td>
                    <td>{l._count.members}</td>
                    <td>{l._count.templates}</td>
                    <td>{l._count.certificates}</td>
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
