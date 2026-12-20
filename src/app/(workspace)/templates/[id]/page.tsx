import Link from "next/link";
import { TemplateEditor } from "@/components/template-editor";
import { PageHeader, StatusBadge } from "@/components/ui";
import { layoutSchema } from "@/lib/layout";
import { getTemplate, versionHistory } from "@/server/services/templates";
import { orDeny, pageActor } from "@/server/session";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  const { id } = await params;
  const template = await orDeny(getTemplate(actor, id));
  const versions = await versionHistory(actor, id);
  return (
    <>
      <PageHeader
        title={template.name}
        description={`Version ${template.version} · ${Math.round(template.pageWidth)} × ${Math.round(template.pageHeight)} pt · ${template.pageWidth >= template.pageHeight ? "landscape" : "portrait"}`}
      >
        <StatusBadge status={template.status} />
      </PageHeader>
      <TemplateEditor
        key={template.id}
        template={{ id: template.id, name: template.name, status: template.status, width: template.pageWidth, height: template.pageHeight }}
        initial={layoutSchema.parse(template.layout).fields}
      />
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
