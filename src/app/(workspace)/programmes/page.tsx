import { ActionButton } from "@/components/action-button";
import { ApiForm } from "@/components/api-form";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { listLabs, listProgrammes } from "@/server/services/labs";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const [labs, programmes] = await Promise.all([listLabs(actor), listProgrammes(actor)]);
  return (
    <>
      <PageHeader title="Programmes and activities" />
      <section className="card mb-4">
        <ApiForm
          url="/api/programmes"
          submitLabel="Add programme"
          inline
          fields={[
            {
              name: "labId",
              label: "Laboratory",
              type: "select",
              required: true,
              options: labs.map((l) => ({ value: l.id, label: l.name })),
            },
            { name: "name", label: "Programme name", required: true, help: "Printed on the certificate, e.g. Summer Internship" },
          ]}
        />
      </section>
      <section className="card">
        {!programmes.length ? (
          <EmptyState title="No programmes yet" />
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
            <table className="table">
              <thead>
                <tr>
                  <th>Programme</th>
                  <th>Laboratory</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {programmes.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.lab.name}</td>
                    <td>
                      <StatusBadge status={p.active ? "ACTIVE" : "ARCHIVED"} />
                    </td>
                    <td>
                      <ActionButton
                        url={`/api/programmes/${p.id}`}
                        method="PATCH"
                        body={{ active: !p.active }}
                        label={p.active ? "Disable" : "Enable"}
                      />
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
