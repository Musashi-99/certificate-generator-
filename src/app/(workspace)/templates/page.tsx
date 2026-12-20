import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { ApiForm } from "@/components/api-form";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { env } from "@/lib/env";
import { listLabs } from "@/server/services/labs";
import { listTemplates } from "@/server/services/templates";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const [labs, templates] = await Promise.all([listLabs(actor), listTemplates(actor)]);
  return (
    <>
      <PageHeader title="Template library" />
      <section className="card mb-4">
        <h3 className="mb-1">Upload a template</h3>
        <p className="help mb-3">Use only artwork the institution has supplied. A one-page PDF gives the best print quality.</p>
        <ApiForm
          url="/api/templates"
          transform="upload"
          submitLabel="Upload template"
          success="Template uploaded"
          redirect="/templates/{id}"
          inline
          fields={[
            {
              name: "labId",
              label: "Laboratory",
              type: "select",
              required: true,
              options: labs.map((l) => ({ value: l.id, label: l.name })),
            },
            { name: "name", label: "Template name", required: true },
            { name: "file", label: "File (PDF, PNG, JPG, SVG)", type: "file", required: true, accept: ".pdf,.png,.jpg,.jpeg,.svg" },
          ]}
        />
      </section>
      {!templates.length ? (
        <EmptyState title="No templates yet" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => (
            <article key={t.id} className="card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/templates/${t.id}/background`}
                alt=""
                loading="lazy"
                className="mb-3 h-40 w-full border border-border object-contain"
              />
              <div className="flex justify-between gap-2">
                <h3>{t.name}</h3>
                <StatusBadge status={t.status} />
              </div>
              <p className="help mb-3">
                {t.lab.name} · version {t.version} · updated {t.updatedAt.toLocaleDateString("en-GB", { timeZone: env.timezone })}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link className="btn btn-sm" href={`/templates/${t.id}`}>
                  {t.status === "DRAFT" ? "Edit" : "Open"}
                </Link>
                <ActionButton
                  url={`/api/templates/${t.id}/action`}
                  body={{ action: "duplicate" }}
                  label="Duplicate"
                  redirect="/templates/{id}"
                  success="Copy created"
                />
                {t.status !== "ARCHIVED" && (
                  <ActionButton
                    url={`/api/templates/${t.id}/action`}
                    body={{ action: "archive" }}
                    label="Archive"
                    success="Archived"
                    confirm={{
                      title: "Archive template?",
                      message: "Professors can no longer select it. Issued certificates are unaffected.",
                    }}
                  />
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
