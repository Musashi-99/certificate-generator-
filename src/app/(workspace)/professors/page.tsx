import { ActionButton } from "@/components/action-button";
import { ApiForm, type FieldSpec } from "@/components/api-form";
import { PageHeader, StatusBadge } from "@/components/ui";
import { db } from "@/server/db";
import { pageActor } from "@/server/session";

const ROLES = [
  { value: "PROFESSOR", label: "Professor" },
  { value: "LAB_ADMIN", label: "Laboratory administrator" },
  { value: "SUPER_ADMIN", label: "Super administrator" },
];

export default async function Page() {
  const actor = await pageActor("SUPER_ADMIN");
  const [users, labs] = await Promise.all([
    db.user.findMany({ include: { labs: { include: { lab: true } } }, orderBy: { name: "asc" } }),
    db.lab.findMany({ orderBy: { name: "asc" } }),
  ]);
  const labOptions = labs.map((l) => ({ value: l.id, label: l.name }));
  const access = (ids: string[], revoke: string[]): FieldSpec[] => [
    { name: "labIds", label: "Assigned laboratories", type: "checkboxes", options: labOptions, defaultValue: ids },
    { name: "revokeLabIds", label: "May revoke certificates in", type: "checkboxes", options: labOptions, defaultValue: revoke },
  ];
  return (
    <>
      <PageHeader title="Professors & Access" description="Accounts are created by invitation only." />
      <section className="card mb-4">
        <h3 className="mb-3">Invite a person</h3>
        <ApiForm
          url="/api/users"
          transform="labs"
          submitLabel="Send invitation"
          success="Invitation created"
          fields={[
            { name: "name", label: "Full name", required: true },
            { name: "email", label: "Institutional email", type: "email", required: true },
            { name: "role", label: "Role", type: "select", required: true, options: ROLES },
            ...access([], []),
          ]}
        />
      </section>
      <section className="card">
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
          <table className="table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Status</th>
                <th>Laboratories</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name}
                    <span className="help block">{u.email}</span>
                  </td>
                  <td>{ROLES.find((r) => r.value === u.role)?.label}</td>
                  <td>
                    <StatusBadge status={u.status} />
                  </td>
                  <td>
                    {u.role === "SUPER_ADMIN"
                      ? "All"
                      : u.labs.map((l) => `${l.lab.code}${l.canRevoke ? " (revoke)" : ""}`).join(", ") || "None"}
                    {u.role !== "SUPER_ADMIN" && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs underline">Edit access</summary>
                        <div className="mt-2">
                          <ApiForm
                            url={`/api/users/${u.id}`}
                            method="PATCH"
                            transform="labs"
                            submitLabel="Save access"
                            fields={access(
                              u.labs.map((l) => l.labId),
                              u.labs.filter((l) => l.canRevoke).map((l) => l.labId),
                            )}
                          />
                        </div>
                      </details>
                    )}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {u.status !== "SUSPENDED" && (
                        <ActionButton
                          url={`/api/users/${u.id}/link`}
                          label={u.status === "INVITED" ? "New invite link" : "Reset link"}
                          success="Link created"
                        />
                      )}
                      {u.id !== actor.id &&
                        (u.status === "SUSPENDED" ? (
                          <ActionButton url={`/api/users/${u.id}`} method="PATCH" body={{ status: "ACTIVE" }} label="Reactivate" />
                        ) : (
                          <ActionButton
                            url={`/api/users/${u.id}`}
                            method="PATCH"
                            body={{ status: "SUSPENDED" }}
                            label="Suspend"
                            confirm={{
                              title: `Suspend ${u.name}?`,
                              message: "They are signed out immediately and cannot sign in or issue certificates.",
                            }}
                          />
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
