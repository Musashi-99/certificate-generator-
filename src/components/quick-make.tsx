"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buildRoster, rosterCsv } from "@/lib/roster";
import { api } from "./api";
import type { IssueOptions } from "./issue-form";

type Status = {
  batch: { status: string; validRows: number; duplicateRows: number; issuedRows: number; failedRows: number };
  rows: { rowNumber: number; status: string; errors: string[]; data: { studentName?: string; studentEmail?: string } | null }[];
};

export function QuickMake({ options }: { options: IssueOptions }) {
  const [templateId, setTemplateId] = useState(options.templates.length === 1 ? options.templates[0].id : "");
  const [programmeId, setProgrammeId] = useState("");
  const [batchName, setBatchName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [shared, setShared] = useState<Record<string, string>>({});
  const [students, setStudents] = useState("");
  const [batchId, setBatchId] = useState("");
  const [result, setResult] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const template = options.templates.find((t) => t.id === templateId);
  const programmes = options.programmes.filter(
    (p) => p.labId === template?.labId && (!template.programmeId || p.id === template.programmeId),
  );
  const programme = template?.programmeId ?? programmeId;
  const custom = template?.custom ?? [];
  const roster = buildRoster(
    students,
    custom.map((f) => f.key),
    { ...shared, start_date: startDate, end_date: endDate },
  );

  const status = result?.batch.status;
  const running = status === "PROCESSING";
  const finished = Boolean(status) && !["UPLOADED", "VALIDATING", "READY", "PROCESSING"].includes(status!);
  const total = result?.rows.filter((r) => ["QUEUED", "ISSUED", "FAILED"].includes(r.status)).length ?? 0;
  const done = result?.rows.filter((r) => ["ISSUED", "FAILED"].includes(r.status)).length ?? 0;
  const issued = result?.rows.filter((r) => r.status === "ISSUED") ?? [];
  const emails = issued.filter((r) => r.data?.studentEmail).length;
  const problems = result?.rows.filter((r) => r.errors.length) ?? [];

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      api<Status>(`/api/batches/${batchId}`)
        .then(setResult)
        .catch((e: Error) => setError(e.message));
    }, 1500);
    return () => clearInterval(timer);
  }, [running, batchId]);

  async function step(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const load = async (id: string) => {
    const next = await api<Status>(`/api/batches/${id}`);
    setResult(next);
    return next;
  };

  const confirm = async (id: string, includeDuplicates: boolean) => {
    await api(`/api/batches/${id}/action`, { body: { action: "confirm", includeDuplicates } });
    await load(id);
  };

  /** Upload, check and generate in one go. Stops to ask only when a line has a problem. */
  const make = (event: React.FormEvent) => {
    event.preventDefault();
    if (!roster.rows.length) return setError("Add at least one student");
    step(async () => {
      setResult(null);
      const form = new FormData();
      form.set("labId", template!.labId);
      form.set("templateId", templateId);
      form.set("programmeId", programme);
      form.set("file", new File([rosterCsv(roster)], `${batchName.trim() || "Students"}.csv`, { type: "text/csv" }));
      const { id } = await api<{ id: string }>("/api/batches", { body: form });
      setBatchId(id);
      const mapping = Object.fromEntries(roster.headers.map((h) => [h, h]));
      await api(`/api/batches/${id}/action`, { body: { action: "validate", mapping } });
      const checked = await load(id);
      if (!checked.batch.duplicateRows && checked.batch.validRows === roster.rows.length) await confirm(id, false);
    });
  };

  const discard = () =>
    step(async () => {
      await api(`/api/batches/${batchId}/action`, { body: { action: "cancel" } });
      setResult(null);
      setBatchId("");
    });

  const email = () =>
    step(async () => {
      const { queued } = await api<{ queued: number }>(`/api/batches/${batchId}/action`, { body: { action: "email" } });
      setNotice(`${queued} email${queued === 1 ? "" : "s"} queued.`);
    });

  if (!options.templates.length)
    return (
      <p className="alert alert-warning">
        There is no active template for your laboratory yet. An administrator adds and activates one under Templates.
      </p>
    );

  // Once a batch exists the form stays locked, so one list is not issued twice by accident.
  const locked = busy || Boolean(result);

  return (
    <div className="max-w-3xl space-y-4">
      <form onSubmit={make} className="space-y-4">
        <fieldset disabled={locked} className="space-y-4">
          <section className="card grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="template">
                Template
              </label>
              <select
                className="input"
                id="template"
                required
                value={templateId}
                onChange={(e) => {
                  setTemplateId(e.target.value);
                  setProgrammeId("");
                  setShared({});
                }}
              >
                <option value="">Choose…</option>
                {options.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {options.labs.length > 1 ? ` (${options.labs.find((l) => l.id === t.labId)?.name})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="programme">
                Programme (Summer / Winter)
              </label>
              <select
                className="input"
                id="programme"
                required
                disabled={Boolean(template?.programmeId)}
                value={programme}
                onChange={(e) => setProgrammeId(e.target.value)}
              >
                <option value="">Choose…</option>
                {programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="batchName">
                Batch name
              </label>
              <input
                className="input"
                id="batchName"
                maxLength={80}
                placeholder="Summer Intern 2026"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="startDate">
                Start date
              </label>
              <input className="input" id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="endDate">
                End date
              </label>
              <input
                className="input"
                id="endDate"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            {custom.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={f.key}>
                  {f.label} (for everyone)
                </label>
                <input
                  className="input"
                  id={f.key}
                  maxLength={200}
                  value={shared[f.key] ?? ""}
                  onChange={(e) => setShared((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              </div>
            ))}
          </section>

          <section className="card space-y-2">
            <label className="label" htmlFor="students">
              Students, one per line
            </label>
            <p className="help" id="students-help">
              {["Name", ...custom.map((f) => f.label), "Email (optional)"].join(", ")}. You can paste straight from Excel. Only the name is
              needed when the fields above apply to everyone.
            </p>
            <textarea
              className="input min-h-56 font-mono"
              id="students"
              aria-describedby="students-help"
              required
              value={students}
              onChange={(e) => setStudents(e.target.value)}
              placeholder={"Arya Gupta\nRohan Mukherjee"}
            />
            <label className="help block">
              Or load a CSV or text file{" "}
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                onChange={(e) => {
                  e.target.files?.[0]?.text().then(setStudents);
                  e.target.value = "";
                }}
              />
            </label>
          </section>

          <button className="btn btn-primary">
            {busy && !result ? "Working…" : `Make ${roster.rows.length || ""} certificate${roster.rows.length === 1 ? "" : "s"}`}
          </button>
        </fieldset>
      </form>

      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}

      {result && status === "READY" && (
        <section className="card space-y-3" aria-live="polite">
          <h3>Please check these students</h3>
          <ul>
            {problems.map((r) => (
              <li key={r.rowNumber}>
                <strong>{r.data?.studentName || "(no name)"}</strong>: {r.errors.join("; ")}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={discard}>
              Fix the list
            </button>
            {result.batch.validRows > 0 && (
              <button type="button" className="btn" disabled={busy} onClick={() => step(() => confirm(batchId, false))}>
                Skip them and make {result.batch.validRows}
              </button>
            )}
            {result.batch.duplicateRows > 0 && (
              <button type="button" className="btn" disabled={busy} onClick={() => step(() => confirm(batchId, true))}>
                Make {result.batch.validRows + result.batch.duplicateRows}, including repeats
              </button>
            )}
          </div>
        </section>
      )}

      {running && (
        <p role="status" className="alert alert-warning">
          Making certificates: {done} of {total} done…
        </p>
      )}

      {result && finished && (
        <section className="card space-y-3" aria-live="polite">
          <h3>
            {issued.length} certificate{issued.length === 1 ? "" : "s"} ready
          </h3>
          {result.batch.failedRows > 0 && (
            <p className="alert alert-error">{result.batch.failedRows} could not be made. Open the batch to retry them.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {issued.length > 0 && (
              <>
                <a className="btn btn-primary" href={`/api/batches/${batchId}/print`} target="_blank" rel="noreferrer">
                  Print all
                </a>
                <a className="btn" href={`/api/batches/${batchId}/zip`}>
                  Download PDFs (ZIP)
                </a>
                {options.emailEnabled && emails > 0 && (
                  <button type="button" className="btn" disabled={busy || Boolean(notice)} onClick={email}>
                    Email to {emails} student{emails === 1 ? "" : "s"}
                  </button>
                )}
              </>
            )}
            <Link className="btn btn-ghost" href={`/batches/${batchId}`}>
              Open batch
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setResult(null);
                setStudents("");
                setNotice("");
              }}
            >
              Make more
            </button>
          </div>
          {notice && (
            <p role="status" className="alert alert-success">
              {notice}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
