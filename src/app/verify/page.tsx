import { redirect } from "next/navigation";
import { VerifySearch } from "@/components/verify-search";

export default async function Page({ searchParams }: { searchParams: Promise<{ number?: string }> }) {
  const { number } = await searchParams;
  if (number) redirect(`/verify/${encodeURIComponent(number.trim())}`);
  return (
    <div className="card">
      <h1 className="mb-2 text-center">Verify a Certificate</h1>
      <p className="mb-4 text-center text-ink-muted">Enter the certificate number printed on the certificate.</p>
      <VerifySearch />
    </div>
  );
}
