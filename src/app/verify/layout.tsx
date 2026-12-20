import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default async function VerifyLayout({ children }: { children: React.ReactNode }) {
  const name = await getSettings().then(
    (s) => s.institutionName,
    () => "Certificate verification",
  );
  return (
    <div className="min-h-screen">
      <div className="navy-surface px-4 pt-12 pb-28 text-center text-white">
        <p className="mx-auto max-w-xl font-display text-xl font-semibold">{name}</p>
      </div>
      <main className="mx-auto -mt-20 max-w-xl animate-rise px-4 pb-12">{children}</main>
    </div>
  );
}
