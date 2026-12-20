"use client";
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

const Field = ({ name, label, type, autoComplete }: { name: string; label: string; type: string; autoComplete: string }) => (
  <div>
    <label className="label" htmlFor={name}>
      {label}
    </label>
    <input className="input" id={name} name={name} type={type} autoComplete={autoComplete} required />
  </div>
);

export function LoginForm() {
  const { error, busy, onSubmit } = useSubmit(async (form) => {
    await api("/api/auth/login", { body: { email: form.get("email"), password: form.get("password") } });
    window.location.href = "/dashboard";
  });
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-3">
      <h1>Sign in</h1>
      <Field name="email" label="Email" type="email" autoComplete="username" />
      <Field name="password" label="Password" type="password" autoComplete="current-password" />
      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}
      <button className="btn btn-primary w-full" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="help">
        <Link href="/forgot-password">Forgot password?</Link> · Accounts are created by invitation. ·{" "}
        <Link href="/verify">Verify a certificate</Link>
      </p>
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
    <form method="post" onSubmit={onSubmit} className="space-y-3">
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
          <button className="btn btn-primary w-full" disabled={busy}>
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
    <form method="post" onSubmit={onSubmit} className="space-y-3">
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
          <button className="btn btn-primary w-full" disabled={busy}>
            Save password
          </button>
        </>
      )}
    </form>
  );
}
