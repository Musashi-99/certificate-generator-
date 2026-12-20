import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { ApiForm } from "@/components/api-form";
import { TemplateEditor } from "@/components/template-editor";
import { PageHeader, StatusBadge } from "@/components/ui";
import { layoutSchema } from "@/lib/layout";
import { listProgrammes } from "@/server/services/labs";
import { getTemplate, versionHistory } from "@/server/services/templates";
import { orDeny, pageActor } from "@/server/session";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const { id } = await params;
  const template = await orDeny(getTemplate(actor, id));
  const [versions, programmes] = await Promise.all([versionHistory(actor, id), listProgrammes(actor, template.labId)]);
  const assets = template.assetReferences as { name: string }[];
  return (
    <>
      <PageHeader
        title={template.name}
        description={`Version ${template.version} · ${Math.round(template.pageWidth)} × ${Math.round(template.pageHeight)} pt · ${template.pageWidth >= template.pageHeight ? "landscape" : "portrait"}`}
      >
        <StatusBadge status={template.status} />
        {template.status === "ACTIVE" && (
          <ActionButton url={`/api/templates/${id}/action`} body={{ action: "deactivate" }} label="Deactivate" success="Deactivated" />
        )}
        {(template.status === "INACTIVE" || template.status === "ARCHIVED") && (
          <ActionButton
            url={`/api/templates/${id}/action`}
            body={{ action: "activate", institutionApproved: true }}
            label="Reactivate"
            success="Template activated"
            confirm={{ title: "Reactivate template?", message: "I confirm the institution still approves this artwork and wording." }}
          />
        )}
      </PageHeader>
      <TemplateEditor
        key={template.id}
        template={{ id: template.id, name: template.name, status: template.status, width: template.pageWidth, height: template.pageHeight }}
        initial={layoutSchema.parse(template.layout).fields}
      />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h3 className="mb-1">Assignment and QR code</h3>
          <p className="help mb-3">Applies to all versions and to future certificates only.</p>
          <ApiForm
            key={`${template.programmeId}-${template.qrEnabled}`}
            url={`/api/templates/${id}/action`}
            submitLabel="Save options"
            fields={[
              { name: "action", label: "", type: "hidden", defaultValue: "options" },
              {
                name: "programmeId",
                label: "Restrict to programme (blank for all)",
                type: "select",
                defaultValue: template.programmeId ?? "",
                options: programmes.map((p) => ({ value: p.id, label: p.name })),
              },
              {
                name: "qr",
                label: "QR code (blank follows the institution default)",
                type: "select",
                defaultValue: template.qrEnabled === null ? "" : template.qrEnabled ? "on" : "off",
                options: [
                  { value: "on", label: "Enabled" },
                  { value: "off", label: "Disabled" },
                ],
              },
            ]}
          />
        </section>
        <section className="card">
          <h3 className="mb-1">Replace file</h3>
          <p className="help mb-3">
            Uploads a new draft version. Current source: <a href={`/api/templates/${id}/source`}>template.{template.sourceType}</a>
            {assets.map((a) => (
              <span key={a.name}>
                , <a href={`/api/templates/${id}/source?asset=${encodeURIComponent(a.name)}`}>{a.name}</a>
              </span>
            ))}
          </p>
          <ApiForm
            url="/api/templates"
            transform="upload"
            submitLabel="Upload new version"
            success="Draft version created"
            redirect="/templates/{id}"
            fields={[
              { name: "replaces", label: "", type: "hidden", defaultValue: id },
              {
                name: "file",
                label: "New file, ZIP or changed files",
                type: "file",
                multiple: true,
                accept: ".zip,.pdf,.png,.jpg,.jpeg,.svg,.html,.htm,.css,.woff,.woff2,.ttf,.otf",
              },
              { name: "folder", label: "…or a folder", type: "file", directory: true },
            ]}
          />
        </section>
      </div>
      <section className="card mt-4">
        <h3 className="mb-2">Version history</h3>
        <ul className="space-y-1">
          {versions.map((v) => (
            <li key={v.id} className="flex items-center gap-3">
              <Link href={`/templates/${v.id}`} aria-current={v.id === id ? "page" : undefined}>
                Version {v.version}
              </Link>
              <StatusBadge status={v.status} />
              <span className="help">{v.createdAt.toLocaleDateString("en-GB")}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
