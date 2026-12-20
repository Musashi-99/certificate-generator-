import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default async function VerifyLayout({ children }: { children: React.ReactNode }) {
  const name = await getSettings().then(
    (s) => s.institutionName,
    () => "Certificate verification",
  );
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <p className="mb-6 text-center font-semibold">{name}</p>
      {children}
    </main>
  );
}
