"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { CopyLinkButton } from "./copy-link-button";
import { Dialog } from "./dialog";

export type IssueOptions = {
  labs: { id: string; name: string }[];
  templates: {
    id: string;
    labId: string;
    programmeId: string | null;
    name: string;
    version: number;
    custom: { key: string; label: string; required: boolean }[];
    qr: { available: boolean; enabled: boolean };
  }[];
  programmes: { id: string; labId: string; name: string }[];
  emailEnabled: boolean;
  canChooseQr: boolean;
};

const empty = { labId: "", templateId: "", programmeId: "", studentName: "", studentEmail: "", startDate: "", endDate: "" };

export function IssueForm({ options }: { options: IssueOptions }) {
  const [values, setValues] = useState({ ...empty, labId: options.labs.length === 1 ? options.labs[0].id : "" });
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [sendEmail, setSendEmail] = useState(false);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "preview" | "issue">("");
  const [confirming, setConfirming] = useState(false);
  const [issued, setIssued] = useState<{ id: string; certificateNumber: string; verificationUrl: string } | null>(null);
  const [qr, setQr] = useState<boolean | undefined>(undefined);
  const requestKey = useRef<string>("");
  const formRef = useRef<HTMLFormElement>(null);

  const templates = options.templates.filter((t) => t.labId === values.labId);
  const template = templates.find((t) => t.id === values.templateId);
  const programmes = options.programmes.filter(
    (p) => p.labId === values.labId && (!template?.programmeId || p.id === template.programmeId),
  );
  const payload = { ...values, customFields: custom, qr };

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  // Any change makes the previous preview and request key stale.
  function change(name: string, value: string) {
    requestKey.current = "";
    setPreview("");
    setIssued(null);
    if (name === "labId" || name === "templateId") setQr(undefined);
    const assigned = name === "templateId" ? options.templates.find((t) => t.id === value)?.programmeId : null;
    setValues((v) => ({
      ...v,
      [name]: value,
      ...(name === "labId" ? { templateId: "", programmeId: "" } : {}),
      ...(assigned ? { programmeId: assigned } : {}),
    }));
  }

  async function doPreview() {
    if (!formRef.current?.reportValidity()) return;
    setBusy("preview");
    setError("");
    try {
      const blob = await api<Blob>("/api/certificates/preview", { body: payload });
      setPreview(URL.createObjectURL(blob));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function doIssue() {
    setBusy("issue");
    setError("");
    requestKey.current ||= crypto.randomUUID();
    try {
      const result = await api<{ id: string; certificateNumber: string; verificationUrl: string }>("/api/certificates", {
        body: { ...payload, sendEmail },
        headers: { "idempotency-key": requestKey.current },
      });
      setIssued(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
      setConfirming(false);
    }
  }

  const input = (name: keyof typeof empty, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={name}>
        {label}
        {props.required && <span aria-hidden> *</span>}
      </label>
      <input className="input" id={name} value={values[name]} onChange={(e) => change(name, e.target.value)} {...props} />
    </div>
  );
  const select = (name: keyof typeof empty, label: string, items: { id: string; name: string }[]) => (
    <div>
      <label className="label" htmlFor={name}>
        {label}
        <span aria-hidden> *</span>
      </label>
      <select className="input" id={name} required value={values[name]} onChange={(e) => change(name, e.target.value)}>
        <option value="">Choose…</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </div>
  );

  if (!options.labs.length)
    return <p className="alert alert-warning">You are not assigned to any active laboratory. Ask an administrator for access.</p>;

  return (
    <div className="grid gap-4 xl:grid-cols-5">
      <form
        ref={formRef}
        className="card space-y-3 xl:col-span-2"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirming(true);
        }}
      >
        {select("labId", "Laboratory", options.labs)}
        {select(
          "templateId",
          "Template",
          templates.map((t) => ({ id: t.id, name: `${t.name} (v${t.version})` })),
        )}
        {values.labId && !templates.length && <p className="alert alert-warning">This laboratory has no active template.</p>}
        {input("studentName", "Student full name", { required: true, maxLength: 100, autoComplete: "off" })}
        {input("studentEmail", "Student email (optional)", { type: "email", maxLength: 200, autoComplete: "off" })}
        {select("programmeId", "Programme / activity", programmes)}
        <div className="grid gap-3 sm:grid-cols-2">
          {input("startDate", "Start date", { type: "date", required: true })}
          {input("endDate", "End date", { type: "date", required: true, min: values.startDate })}
        </div>
        {template?.custom.map((f) => (
          <div key={f.key}>
            <label className="label" htmlFor={f.key}>
              {f.label}
              {f.required && <span aria-hidden> *</span>}
            </label>
            <input
              className="input"
              id={f.key}
              required={f.required}
              maxLength={200}
              value={custom[f.key] ?? ""}
              onChange={(e) => {
                requestKey.current = "";
                setPreview("");
                setIssued(null);
                setCustom((c) => ({ ...c, [f.key]: e.target.value }));
              }}
            />
          </div>
        ))}
        {options.canChooseQr && template?.qr.available && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={qr ?? template.qr.enabled}
              onChange={(e) => {
                requestKey.current = "";
                setPreview("");
                setIssued(null);
                setQr(e.target.checked);
              }}
            />
            Print a verification QR code
          </label>
        )}
        {options.emailEnabled && values.studentEmail && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
            Email the PDF to the student
          </label>
        )}
        {error && (
          <p role="alert" className="alert alert-error">
            {error}
          </p>
        )}
        {issued && (
          <div role="status" className="alert alert-success">
            <p>
              Certificate <strong className="mono">{issued.certificateNumber}</strong> issued.
            </p>
            <p className="mt-2 flex flex-wrap gap-2">
              <a className="btn btn-sm" href={`/api/certificates/${issued.id}/download`}>
                Download PDF
              </a>
              <Link className="btn btn-sm" href={`/certificates/${issued.id}`}>
                View certificate
              </Link>
              <CopyLinkButton url={issued.verificationUrl} label="Copy Verification Link" />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  change("studentName", "");
                  change("studentEmail", "");
                }}
              >
                Issue another
              </button>
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={Boolean(busy)} onClick={doPreview}>
            {busy === "preview" ? "Rendering…" : "Preview"}
          </button>
          <button className="btn btn-primary" disabled={Boolean(busy) || Boolean(issued)}>
            Issue Certificate
          </button>
        </div>
      </form>

      <section className="card xl:col-span-3" aria-live="polite">
        <h3 className="mb-3">Preview</h3>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Watermarked certificate preview" className="w-full border border-border" />
        ) : (
          <p className="rounded-xl border border-dashed border-border-strong p-10 text-center text-ink-muted">
            Fill in the form and choose Preview. A preview is watermarked and does not issue anything.
          </p>
        )}
      </section>

      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Confirm issuance">
        <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-ink-muted">Recipient</dt>
          <dd className="font-semibold">{values.studentName}</dd>
          <dt className="text-ink-muted">Laboratory</dt>
          <dd>{options.labs.find((l) => l.id === values.labId)?.name}</dd>
          <dt className="text-ink-muted">Programme</dt>
          <dd>{programmes.find((p) => p.id === values.programmeId)?.name}</dd>
          <dt className="text-ink-muted">Dates</dt>
          <dd>
            {values.startDate} to {values.endDate}
          </dd>
        </dl>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => setConfirming(false)}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={busy === "issue"} onClick={doIssue}>
            {busy === "issue" ? "Issuing…" : "Confirm and issue"}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
