"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";
import { Dialog } from "./dialog";
import { useToast } from "./toast";

type Props = {
  url: string;
  method?: string;
  body?: unknown;
  label: string;
  className?: string;
  success?: string;
  confirm?: { title: string; message: string };
  /** Path to open afterwards; "{id}" is replaced with the returned id. */
  redirect?: string;
};

export function ActionButton({ url, method = "POST", body, label, className = "btn btn-sm", success = "Saved", confirm, redirect }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState("");

  async function run() {
    setBusy(true);
    try {
      const result = await api<{ id?: string; link?: string }>(url, { method, body });
      setAsking(false);
      if (result?.link) setLink(result.link);
      toast(success);
      if (redirect) router.push(redirect.replace("{id}", result?.id ?? ""));
      router.refresh();
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => (confirm ? setAsking(true) : run())}>
        {busy ? "Working…" : label}
      </button>
      {confirm && (
        <Dialog open={asking} onClose={() => setAsking(false)} title={confirm.title}>
          <p className="mb-4">{confirm.message}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
              Confirm
            </button>
          </div>
        </Dialog>
      )}
      <Dialog open={Boolean(link)} onClose={() => setLink("")} title="One-time link">
        <p className="mb-2">Send this link to the user through a trusted channel. It works once.</p>
        <input className="input mono" readOnly value={link} aria-label="One-time link" onFocus={(e) => e.target.select()} />
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn" onClick={() => setLink("")}>
            Close
          </button>
        </div>
      </Dialog>
    </>
  );
}
