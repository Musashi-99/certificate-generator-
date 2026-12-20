"use client";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "./api";

function useSubmit(action: (form: FormData) => Promise<void>) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await action(new FormData(event.currentTarget));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, onSubmit };
}

function Field({ name, label, type, autoComplete }: { name: string; label: string; type: string; autoComplete: string }) {
  const [revealed, setRevealed] = useState(false);
  const secret = type === "password";
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <div className="relative">
        <input
          className={`input ${secret ? "pr-13" : ""}`}
          id={name}
          name={name}
          type={secret && revealed ? "text" : type}
          autoComplete={autoComplete}
          required
        />
        {secret && (
          <button
            type="button"
            className="absolute inset-y-0 right-1 my-auto grid size-10 cursor-pointer place-items-center rounded-lg text-ink-muted hover:bg-surface-muted"
            aria-label="Reveal characters"
            aria-pressed={revealed}
            aria-controls={name}
            onClick={() => setRevealed(!revealed)}
          >
            {revealed ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
          </button>
        )}
      </div>
    </div>
  );
}

export function LoginForm() {
  const { error, busy, onSubmit } = useSubmit(async (form) => {
    await api("/api/auth/login", { body: { email: form.get("email"), password: form.get("password") } });
    window.location.href = "/dashboard";
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4">
      <div className="mb-6">
        <h1>Sign in</h1>
        <p className="mt-1 text-ink-muted">Welcome back. Use your ID or institutional email.</p>
      </div>
      <Field name="email" label="ID or email" type="text" autoComplete="username" />
      <Field name="password" label="Password" type="password" autoComplete="current-password" />
      <p className="text-right text-sm">
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-lg w-full" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <div className="border-t border-border pt-5">
        <Link href="/verify" className="btn btn-lg w-full">
          <ShieldCheck aria-hidden className="size-5" />
          Verify a certificate
        </Link>
        <p className="help text-center">Accounts are created by invitation.</p>
      </div>
    </form>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState<null | boolean>(null);
  const { error, busy, onSubmit } = useSubmit(async (form) => {
    const result = await api<{ emailEnabled: boolean }>("/api/auth/forgot", { body: { email: form.get("email") } });
    setSent(result.emailEnabled);
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4">
      <h1>Reset password</h1>
      {sent !== null ? (
        <p role="status" className="alert alert-success">
          {sent
            ? "If an active account exists for that address, a reset link has been sent."
            : "Email is not configured. Ask your administrator for a reset link."}
        </p>
      ) : (
        <>
          <Field name="email" label="Email" type="email" autoComplete="username" />
          {error && (
            <p role="alert" className="alert alert-error">
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-lg w-full" disabled={busy}>
            Send reset link
          </button>
        </>
      )}
      <p className="help">
        <Link href="/login">Back to sign in</Link>
      </p>
    </form>
  );
}

export function SetPasswordForm() {
  const [done, setDone] = useState(false);
  const { error, busy, onSubmit } = useSubmit(async (form) => {
    if (form.get("password") !== form.get("confirm")) throw new Error("Passwords do not match");
    await api("/api/auth/set-password", { body: { token: window.location.hash.slice(1), password: form.get("password") } });
    setDone(true);
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4">
      <h1>Set your password</h1>
      {done ? (
        <p role="status" className="alert alert-success">
          Password saved. <Link href="/login">Sign in</Link>
        </p>
      ) : (
        <>
          <Field name="password" label="New password (at least 12 characters)" type="password" autoComplete="new-password" />
          <Field name="confirm" label="Confirm password" type="password" autoComplete="new-password" />
          {error && (
            <p role="alert" className="alert alert-error">
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-lg w-full" disabled={busy}>
            Save password
          </button>
        </>
      )}
    </form>
  );
}
