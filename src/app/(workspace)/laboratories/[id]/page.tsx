import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { ApiForm } from "@/components/api-form";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { hasLab } from "@/server/authz";
import { db } from "@/server/db";
import { pageActor } from "@/server/session";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const { id } = await params;
  if (!hasLab(actor, id)) notFound();
  const lab = await db.lab.findUnique({
    where: { id },
    include: {
      members: { include: { user: true } },
      programmes: { orderBy: { name: "asc" } },
      templates: { orderBy: { updatedAt: "desc" } },
    },
  });
  if (!lab) notFound();
  return (
    <>
      <PageHeader title={lab.name} description={`Code ${lab.code}`}>
        <StatusBadge status={lab.active ? "ACTIVE" : "ARCHIVED"} />
        {actor.role === "SUPER_ADMIN" && (
          <ActionButton
            url={`/api/labs/${lab.id}`}
            method="PATCH"
            body={{ active: !lab.active }}
            label={lab.active ? "Deactivate" : "Activate"}
            confirm={{
              title: lab.active ? "Deactivate laboratory?" : "Activate laboratory?",
              message: lab.active
                ? "No new certificates can be issued for this laboratory. Existing ones stay verifiable."
                : "Certificates can be issued again.",
            }}
          />
        )}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card">
          <h3 className="mb-3">People</h3>
          {!lab.members.length && (
            <EmptyState title="Nobody assigned">{actor.role === "SUPER_ADMIN" && <Link href="/professors">Assign people</Link>}</EmptyState>
          )}
          <ul className="space-y-2">
            {lab.members.map((m) => (
              <li key={m.userId}>
                {m.user.name}
                <span className="help block">
                  {m.user.role.replace("_", " ").toLowerCase()}
                  {m.canRevoke ? " · may revoke" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h3 className="mb-3">Programmes</h3>
          <ul className="mb-4 space-y-2">
            {lab.programmes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2">
                <span className={p.active ? "" : "text-ink-muted line-through"}>{p.name}</span>
                <ActionButton
                  url={`/api/programmes/${p.id}`}
                  method="PATCH"
                  body={{ active: !p.active }}
                  label={p.active ? "Disable" : "Enable"}
                />
              </li>
            ))}
          </ul>
          <ApiForm
            url="/api/programmes"
            submitLabel="Add programme"
            fields={[
              { name: "name", label: "Programme name", required: true },
              {
                name: "labId",
                label: "Laboratory",
                type: "select",
                required: true,
                options: [{ value: lab.id, label: lab.name }],
                defaultValue: lab.id,
              },
            ]}
          />
        </section>
        <section className="card">
          <h3 className="mb-3">Templates</h3>
          {!lab.templates.length && (
            <EmptyState title="No templates">
              <Link href="/templates">Upload one</Link>
            </EmptyState>
          )}
          <ul className="space-y-2">
            {lab.templates.map((t) => (
              <li key={t.id} className="flex justify-between gap-2">
                <Link href={`/templates/${t.id}`}>
                  {t.name} v{t.version}
                </Link>
                <StatusBadge status={t.status} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
