import { BadgeCheck, FileStack, QrCode } from "lucide-react";
import { APP_NAME, SHORT_NAME } from "@/lib/institution";

const POINTS = [
  { Icon: FileStack, text: "Issue one certificate or a whole batch" },
  { Icon: QrCode, text: "Every certificate carries its own QR code" },
  { Icon: BadgeCheck, text: "Anyone can check that it is genuine" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[1.1fr_1fr]">
      <aside className="navy-surface relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        {/* Certificate-style seal rings, decoration only. */}
        <svg aria-hidden className="pointer-events-none absolute -top-40 -right-40 size-[36rem] text-white/10" viewBox="0 0 400 400">
          {Array.from({ length: 24 }, (_, i) => (
            <ellipse
              key={i}
              cx="200"
              cy="200"
              rx="190"
              ry="72"
              fill="none"
              stroke="currentColor"
              transform={`rotate(${i * 7.5} 200 200)`}
            />
          ))}
        </svg>
        <p className="relative flex items-center gap-3 text-lg font-semibold">
          <span aria-hidden className="brand-mark">
            IE
          </span>
          {SHORT_NAME}
        </p>
        <div className="relative max-w-lg animate-rise">
          <p className="font-display text-5xl leading-[1.12] font-semibold xl:text-6xl">
            Certificates that can be <em className="text-accent">proven.</em>
          </p>
          <ul className="mt-10 space-y-4 text-lg text-white/85">
            {POINTS.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-4">
                <span className="grid size-11 place-items-center rounded-xl border border-white/15 bg-white/5">
                  <Icon aria-hidden className="size-5 text-accent" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/65">{APP_NAME}</p>
      </aside>
      <main className="flex min-h-screen flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-md animate-rise">
          <p className="mb-8 flex items-center gap-3 font-semibold lg:hidden">
            <span aria-hidden className="brand-mark">
              IE
            </span>
            {APP_NAME}
          </p>
          {children}
        </div>
      </main>
    </div>
  );
}
