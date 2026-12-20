"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { CopyLinkButton } from "./copy-link-button";
import { Dialog } from "./dialog";
import { Stepper } from "./stepper";
import { StatusBadge } from "./ui";

type Row = {
  id: string;
  rowNumber: number;
  status: string;
  errors: string[];
  raw: Record<string, string | number>;
  data: { studentName?: string } | null;
  certificate: { id: string; certificateNumber: string; verificationUrl: string } | null;
};
type Data = {
  qr: { choosable: boolean; enabled: boolean };
  batch: {
    id: string;
    status: string;
    fileName: string;
    lab: string;
    template: string;
    headers: string[];
    mapping: Record<string, string>;
    totalRows: number;
    validRows: number;
    invalidRows: number;
    duplicateRows: number;
    issuedRows: number;
    failedRows: number;
    isOwner: boolean;
  };
  columns: { key: string; label: string; required: boolean }[];
  rows: Row[];
};

export function BatchView({ id, emailEnabled }: { id: string; emailEnabled: boolean }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [remap, setRemap] = useState(false);
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [qr, setQr] = useState<boolean | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const next = await api<Data>(`/api/batches/${id}`);
      setData(next);
      setMapping((m) => (Object.keys(m).length ? m : next.batch.mapping));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);
  const status = data?.batch.status;
  useEffect(() => {
    if (status !== "PROCESSING" && status !== "VALIDATING") return;
    const timer = setInterval(load, 1500);
    return () => clearInterval(timer);
  }, [status, load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/batches/${id}/action`, { body });
      setRemap(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  if (!data)
    return error ? (
      <p role="alert" className="alert alert-error">
        {error}
      </p>
    ) : (
      <p role="status">Loading batch…</p>
    );
  const { batch, columns, rows } = data;
  const mappingStep = batch.status === "UPLOADED" || (batch.status === "READY" && remap);
  const step = mappingStep ? 2 : batch.status === "READY" || batch.status === "VALIDATING" ? 3 : 4;
  const toGenerate = batch.validRows + (includeDuplicates ? batch.duplicateRows : 0);
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const confirmedTotal = rows.filter((r) => ["QUEUED", "ISSUED", "FAILED"].includes(r.status)).length;
  const processed = count("ISSUED") + count("FAILED");
  const percent = confirmedTotal ? Math.round((processed / confirmedTotal) * 100) : 0;
  const finished = ["COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "CANCELLED"].includes(batch.status);
  const visible = rows.filter(
    (r) =>
      filter === "all" || (filter === "problems" ? ["INVALID", "DUPLICATE", "FAILED", "SKIPPED"].includes(r.status) : r.status === filter),
  );
  const nameOf = (r: Row) => r.data?.studentName ?? String(r.raw[mapping.student_name] ?? "");
  const stats: [string, number][] = [
    ["Total rows", batch.totalRows],
    ["Valid", batch.validRows],
    ["Invalid", batch.invalidRows],
    ["Duplicate", batch.duplicateRows],
    ["Missing names", rows.filter((r) => r.errors.includes("Student name is missing")).length],
    ["Date problems", rows.filter((r) => r.errors.some((e) => /date/i.test(e))).length],
  ];

  return (
    <>
      <Stepper current={step} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="text-ink-muted">
          {batch.fileName} · {batch.lab} · {batch.template}
        </p>
        <StatusBadge status={batch.status} />
      </div>
      {error && (
        <p role="alert" className="alert alert-error mb-4">
          {error}
        </p>
      )}

      {mappingStep && (
        <form
          className="card mb-4"
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "validate", mapping, requireEmail: sendEmail });
          }}
        >
          <h3 className="mb-3">3. Map columns</h3>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
            <table className="table">
              <thead>
                <tr>
                  <th>Certificate field</th>
                  <th>Spreadsheet column</th>
                  <th>Sample values</th>
                </tr>
              </thead>
              <tbody>
                {columns.map((c) => (
                  <tr key={c.key}>
                    <td>
                      <label htmlFor={`map-${c.key}`}>
                        {c.label}
                        {c.required ? " *" : ""}
                      </label>
                    </td>
                    <td>
                      <select
                        id={`map-${c.key}`}
                        className="input"
                        required={c.key === "student_name"}
                        value={mapping[c.key] ?? ""}
                        onChange={(e) => setMapping((m) => ({ ...m, [c.key]: e.target.value }))}
                      >
                        <option value="">Not mapped</option>
                        {batch.headers.map((h) => (
                          <option key={h}>{h}</option>
                        ))}
                      </select>
                    </td>
                    <td className="text-ink-muted">
                      {mapping[c.key]
                        ? rows
                            .slice(0, 3)
                            .map((r) => String(r.raw[mapping[c.key]] ?? ""))
                            .filter(Boolean)
                            .join(", ")
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {emailEnabled && (
            <label className="mt-3 flex items-center gap-2">
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
              Email each certificate (requires an email on every row)
            </label>
          )}
          <button className="btn btn-primary mt-3" disabled={busy || !batch.isOwner}>
            {busy ? "Validating…" : "Validate rows"}
          </button>
        </form>
      )}

      {!mappingStep && batch.status !== "UPLOADED" && (
        <div aria-live="polite">
          {step === 3 && (
            <section className="card mb-4">
              <h3 className="mb-3">4. Validate</h3>
              <dl className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {stats.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-ink-muted">{label}</dt>
                    <dd className="text-2xl font-[650]">{value}</dd>
                  </div>
                ))}
              </dl>
              {batch.duplicateRows > 0 && (
                <label className="mb-2 flex items-center gap-2">
                  <input type="checkbox" checked={includeDuplicates} onChange={(e) => setIncludeDuplicates(e.target.checked)} />
                  Also generate the {batch.duplicateRows} duplicate rows
                </label>
              )}
              {emailEnabled && (
                <label className="mb-2 flex items-center gap-2">
                  <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
                  Email certificates to students who have an address
                </label>
              )}
              {data.qr.choosable && (
                <label className="mb-2 flex items-center gap-2">
                  <input type="checkbox" checked={qr ?? data.qr.enabled} onChange={(e) => setQr(e.target.checked)} />
                  Print a verification QR code on these certificates
                </label>
              )}
              <p className="mb-3">Invalid rows are not generated. Correct the spreadsheet and upload it again to include them.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !batch.isOwner || !toGenerate}
                  onClick={() => setConfirming(true)}
                >
                  Generate {toGenerate} certificate{toGenerate === 1 ? "" : "s"}
                </button>
                <button type="button" className="btn" onClick={() => setRemap(true)}>
                  Change mapping
                </button>
                <a className="btn" href={`/api/batches/${id}/report?failures=1&format=csv`}>
                  Download error report
                </a>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act({ action: "cancel" })}>
                  Cancel batch
                </button>
              </div>
            </section>
          )}
          {step === 4 && (
            <section className="card mb-4">
              <h3 className="mb-3">5. Generate</h3>
              <div
                className="h-3 overflow-hidden rounded-full bg-surface-muted"
                role="progressbar"
                aria-label="Batch progress"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
              </div>
              <p className="my-2" role="status">
                {percent}% · {processed} of {confirmedTotal} processed · {count("ISSUED")} successful · {count("FAILED")} failed
              </p>
              <div className="flex flex-wrap gap-2">
                {count("ISSUED") > 0 && (
                  <a className="btn btn-primary" href={`/api/batches/${id}/zip`}>
                    Download ZIP
                  </a>
                )}
                <a className="btn" href={`/api/batches/${id}/report?format=csv`}>
                  Results CSV
                </a>
                <a className="btn" href={`/api/batches/${id}/report?format=xlsx`}>
                  Results XLSX
                </a>
                {count("FAILED") > 0 && (
                  <>
                    <a className="btn" href={`/api/batches/${id}/report?failures=1&format=csv`}>
                      Failure report
                    </a>
                    <button type="button" className="btn" disabled={busy} onClick={() => act({ action: "retry" })}>
                      Retry failed rows
                    </button>
                  </>
                )}
                {!finished && (
                  <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act({ action: "cancel" })}>
                    Cancel remaining
                  </button>
                )}
                {finished && (
                  <Link className="btn btn-ghost" href="/bulk">
                    New batch
                  </Link>
                )}
              </div>
            </section>
          )}
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3>Rows</h3>
              <label className="flex items-center gap-2">
                Show
                <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="all">All rows</option>
                  <option value="problems">Problems only</option>
                  <option value="ISSUED">Issued</option>
                </select>
              </label>
            </div>
            <div className="table-wrap max-h-[480px] overflow-y-auto" tabIndex={0} role="region" aria-label="Table">
              <table className="table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Student name</th>
                    <th>Result</th>
                    <th>Reason</th>
                    <th>Certificate</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td>{r.rowNumber}</td>
                      <td>{nameOf(r) || <span className="text-ink-muted">(blank)</span>}</td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                      <td>{r.errors.join("; ")}</td>
                      <td className="mono">
                        {r.certificate && (
                          <span className="flex items-center gap-2">
                            <Link href={`/certificates/${r.certificate.id}`}>{r.certificate.certificateNumber}</Link>
                            <CopyLinkButton url={r.certificate.verificationUrl} />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Confirm bulk generation">
        <p className="mb-4">
          This issues {toGenerate} real certificate{toGenerate === 1 ? "" : "s"} with unique numbers
          {sendEmail ? " and emails them to students" : ""}.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => setConfirming(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => act({ action: "confirm", includeDuplicates, sendEmail, qr })}
          >
            Confirm and generate
          </button>
        </div>
      </Dialog>
    </>
  );
}
