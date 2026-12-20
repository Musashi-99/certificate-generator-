"use client";
import { SHORT_NAME } from "@/lib/institution";
import {
  BarChart3,
  BookOpen,
  Building2,
  FilePlus2,
  FileStack,
  Files,
  HelpCircle,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  ShieldX,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

const item = (href: string, label: string, Icon: typeof Menu) => ({ href, label, Icon });

const PROFESSOR = [
  item("/make", "Make Certificates", FilePlus2),
  item("/dashboard", "Overview", LayoutDashboard),
  item("/certificates", "Certificates", Files),
  item("/batches", "Batches", FileStack),
  item("/verify", "Verification", ShieldCheck),
  item("/help", "Help", HelpCircle),
];
const LAB_ADMIN = [
  item("/make", "Make Certificates", FilePlus2),
  item("/dashboard", "Overview", LayoutDashboard),
  item("/certificates", "Certificates", Files),
  item("/batches", "Batches", FileStack),
  item("/templates", "Templates", LayoutTemplate),
  item("/laboratories", "Laboratories", Building2),
  item("/programmes", "Programmes", BookOpen),
  item("/revocations", "Revocations", ShieldX),
  item("/reports", "Reports", BarChart3),
  item("/audit-logs", "Audit Logs", ScrollText),
  item("/verification-activity", "Verification Activity", ShieldCheck),
  item("/help", "Help", HelpCircle),
];
const SUPER = [
  ...LAB_ADMIN.slice(0, 7),
  item("/professors", "Professors & Access", Users),
  ...LAB_ADMIN.slice(7, 11),
  item("/settings", "Settings", Settings),
  LAB_ADMIN[11],
];

export function AppShell({
  user,
  labs,
  attention,
  children,
}: {
  user: { name: string; role: string };
  labs: string[];
  attention: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = user.role === "SUPER_ADMIN" ? SUPER : user.role === "LAB_ADMIN" ? LAB_ADMIN : PROFESSOR;
  const current = nav.find((n) => pathname.startsWith(n.href));

  async function signOut() {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div className="min-h-screen lg:flex">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">
        Skip to content
      </a>
      <aside
        className={`${open ? "block" : "hidden"} fixed inset-y-0 left-0 z-40 navy-surface w-68 overflow-y-auto p-4 text-white shadow-lift lg:shadow-none lg:sticky lg:top-0 lg:block lg:h-screen`}
      >
        <div className="mb-6 flex items-center justify-between border-b border-white/10 px-1 pt-1 pb-5">
          <span className="flex items-center gap-3 font-semibold">
            <span aria-hidden className="brand-mark">
              IE
            </span>
            {SHORT_NAME}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm text-white hover:bg-white/10 lg:hidden"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <X className="size-4" />
          </button>
        </div>
        <nav aria-label="Main">
          {nav.map(({ href, label, Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`relative mb-1 flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2 no-underline transition-colors ${active ? "bg-white/12 font-semibold text-white before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:rounded-full before:bg-accent" : "text-white/75 hover:bg-white/7 hover:text-white"}`}
              >
                <Icon aria-hidden className={`size-5 shrink-0 ${active ? "text-accent" : ""}`} />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-18 items-center justify-between gap-3 border-b border-border bg-surface/85 px-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn btn-ghost btn-sm lg:hidden"
              aria-label="Open menu"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <Menu className="size-5" />
            </button>
            <span className="font-display text-lg font-semibold">{current?.label ?? "Workspace"}</span>
          </div>
          <div className="flex items-center gap-2">
            {attention > 0 && (
              <Link href="/batches" className="alert alert-warning py-1.5 text-sm font-semibold no-underline">
                {attention} need attention
              </Link>
            )}
            <details className="relative">
              <summary className="btn btn-ghost list-none">
                <UserCircle aria-hidden className="size-5" />
                <span className="sr-only max-w-40 truncate sm:not-sr-only">{user.name}</span>
              </summary>
              <div className="absolute right-0 z-30 mt-1 w-72 animate-rise rounded-2xl border border-border bg-surface p-4 shadow-lift">
                <p className="font-semibold">{user.name}</p>
                <p className="text-xs text-ink-muted">{user.role.replace("_", " ").toLowerCase()}</p>
                <p className="help mb-2">
                  {user.role === "SUPER_ADMIN" ? "All laboratories" : labs.join(", ") || "No laboratories assigned"}
                </p>
                <Link href="/account" className="btn btn-sm mb-2 w-full">
                  Account settings
                </Link>
                <button type="button" className="btn btn-sm w-full" onClick={signOut}>
                  <LogOut aria-hidden className="size-4" />
                  Sign out
                </button>
              </div>
            </details>
          </div>
        </header>
        <main id="content" className="mx-auto max-w-[1440px] p-4 *:animate-rise md:p-6 lg:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}
