import { CertificateList } from "@/components/certificate-list";
import { pageActor } from "@/server/session";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <CertificateList actor={await pageActor()} search={await searchParams} path="/certificates" title="Certificates" />;
}
