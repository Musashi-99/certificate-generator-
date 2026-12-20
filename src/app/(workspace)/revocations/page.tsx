import { CertificateList } from "@/components/certificate-list";
import { pageActor } from "@/server/session";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const actor = await pageActor("SUPER_ADMIN", "LAB_ADMIN");
  return (
    <CertificateList actor={actor} search={await searchParams} path="/revocations" title="Revoked certificates" fixedStatus="REVOKED" />
  );
}
