import Link from "next/link";
import type { Actor } from "@/server/authz";
import { db } from "@/server/db";
import { listCertificates } from "@/server/services/certificates";
import { listLabs, listProgrammes } from "@/server/services/labs";
import { CertificateFilters } from "./certificate-filters";
import { CertificateTable } from "./certificate-table";
import { PageHeader } from "./ui";

export async function CertificateList({
  actor,
  search,
  path,
  title,
  fixedStatus,
}: {
  actor: Actor;
  search: Record<string, string | undefined>;
  path: string;
  title: string;
  fixedStatus?: "REVOKED";
}) {
  const filters: Record<string, string | undefined> = { ...search, ...(fixedStatus ? { status: fixedStatus } : {}) };
  const [result, labs, programmes, professors] = await Promise.all([
    listCertificates(actor, filters).catch(() => ({ items: [], total: 0, page: 1, pages: 1 })),
    listLabs(actor),
    listProgrammes(actor),
    actor.role === "PROFESSOR"
      ? []
      : db.user.findMany({
          where: actor.role === "SUPER_ADMIN" ? {} : { labs: { some: { labId: { in: actor.labs.map((l) => l.labId) } } } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
  ]);
  const query = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => Boolean(e[1])));
  const pageLink = (page: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(page));
    return `${path}?${next}`;
  };

  return (
    <>
      <PageHeader title={title} description={`${result.total} matching record${result.total === 1 ? "" : "s"}`}>
        <a className="btn" href={`/api/reports/certificates?${query}&format=csv`}>
          Export CSV
        </a>
        <a className="btn" href={`/api/reports/certificates?${query}&format=xlsx`}>
          Export XLSX
        </a>
      </PageHeader>
      <CertificateFilters values={filters} labs={labs} programmes={programmes} professors={professors} fixedStatus={Boolean(fixedStatus)} />
      <section className="card">
        <CertificateTable rows={result.items} />
        {result.pages > 1 && (
          <nav aria-label="Pagination" className="mt-3 flex items-center justify-end gap-3">
            {result.page > 1 && (
              <Link className="btn btn-sm" href={pageLink(result.page - 1)}>
                Previous
              </Link>
            )}
            <span>
              Page {result.page} of {result.pages}
            </span>
            {result.page < result.pages && (
              <Link className="btn btn-sm" href={pageLink(result.page + 1)}>
                Next
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}
