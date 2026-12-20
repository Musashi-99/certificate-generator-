import { APP_NAME } from "@/lib/institution";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-4">
      <p className="mb-4 flex items-center gap-2 font-semibold">
        <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-[#c2461a] text-white">
          IE
        </span>
        {APP_NAME}
      </p>
      <div className="card">{children}</div>
    </main>
  );
}
