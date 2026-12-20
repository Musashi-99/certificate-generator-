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
        className={`${open ? "block" : "hidden"} fixed inset-y-0 left-0 z-40 w-60 overflow-y-auto border-r border-border bg-surface p-3 lg:sticky lg:top-0 lg:block lg:h-screen`}
      >
        <div className="mb-4 flex items-center justify-between px-2 py-2">
          <span className="flex items-center gap-2 font-semibold">
            <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-[#c2461a] text-white">
              IE
            </span>
            {SHORT_NAME}
          </span>
          <button type="button" className="btn btn-ghost btn-sm lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}>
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
                className={`mb-0.5 flex items-center gap-3 rounded-[10px] px-3 py-2.5 no-underline ${active ? "bg-primary-soft font-semibold" : "text-ink-muted hover:bg-surface-muted"}`}
              >
                <Icon aria-hidden className={`size-4 ${active ? "text-primary" : ""}`} />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-[70px] items-center justify-between gap-3 border-b border-border bg-surface px-4 md:px-8">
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
            <span className="font-semibold">{current?.label ?? "Workspace"}</span>
          </div>
          <div className="flex items-center gap-2">
            {attention > 0 && (
              <Link href="/batches" className="alert alert-warning py-1 text-xs no-underline">
                {attention} need attention
              </Link>
            )}
            <details className="relative">
              <summary className="btn btn-ghost list-none">
                <UserCircle aria-hidden className="size-5" />
                <span className="max-w-40 truncate">{user.name}</span>
              </summary>
              <div className="absolute right-0 z-30 mt-1 w-64 rounded-xl border border-border bg-surface p-3 shadow-lg">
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
        <main id="content" className="mx-auto max-w-[1440px] p-4 md:p-5 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
