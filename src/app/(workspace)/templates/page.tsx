import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { ApiForm } from "@/components/api-form";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { env } from "@/lib/env";
import { listLabs, listProgrammes } from "@/server/services/labs";
import { listTemplates } from "@/server/services/templates";
import { pageActor } from "@/server/session";

export default async function Page({ searchParams }: { searchParams: Promise<{ labId?: string; programmeId?: string }> }) {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const filter = await searchParams;
  const [labs, programmes, templates] = await Promise.all([listLabs(actor), listProgrammes(actor), listTemplates(actor, filter)]);
  return (
    <>
      <PageHeader title="Template library" />
      <section className="card mb-4">
        <h3 className="mb-1">Upload a template</h3>
        <p className="help mb-3">
          Use only artwork the institution has supplied. Choose a ZIP, a folder, or one or more files; the template and the images, styles
          and fonts it uses are picked out automatically. A one-page PDF gives the best print quality.
        </p>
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
            {
              name: "file",
              label: "File or ZIP (PDF, PNG, JPG, SVG, HTML)",
              type: "file",
              multiple: true,
              accept: ".zip,.pdf,.png,.jpg,.jpeg,.svg,.html,.htm,.css,.woff,.woff2,.ttf,.otf",
            },
            { name: "folder", label: "…or a folder", type: "file", directory: true },
          ]}
        />
      </section>
      <form method="get" className="card mb-4 flex flex-wrap items-end gap-3">
        <label>
          <span className="label">Show lab</span>
          <select name="labId" className="input" defaultValue={filter.labId ?? ""}>
            <option value="">All</option>
            {labs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Show programme</span>
          <select name="programmeId" className="input" defaultValue={filter.programmeId ?? ""}>
            <option value="">All</option>
            {programmes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.lab.name} · {p.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn">Filter</button>
      </form>
      {!templates.length ? (
        <EmptyState title="No templates found" />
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
                {t.lab.name} · {t.programme?.name ?? "All programmes"} · version {t.version} · updated{" "}
                {t.updatedAt.toLocaleDateString("en-GB", { timeZone: env.timezone })}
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
                {t.status === "ACTIVE" && (
                  <ActionButton
                    url={`/api/templates/${t.id}/action`}
                    body={{ action: "deactivate" }}
                    label="Deactivate"
                    success="Deactivated"
                  />
                )}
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
