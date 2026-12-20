"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";
import type { IssueOptions } from "./issue-form";
import { Stepper } from "./stepper";

export function BulkUpload({ options, limits }: { options: IssueOptions; limits: { mb: number; rows: number } }) {
  const router = useRouter();
  const [labId, setLabId] = useState(options.labs.length === 1 ? options.labs[0].id : "");
  const [templateId, setTemplateId] = useState("");
  const [programmeId, setProgrammeId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const templates = options.templates.filter((t) => t.labId === labId);
  const assigned = templates.find((t) => t.id === templateId)?.programmeId;
  const programmes = options.programmes.filter((p) => p.labId === labId && (!assigned || p.id === assigned));

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return setError("Choose a CSV or XLSX file");
    if (file.size > limits.mb * 1024 * 1024) return setError(`The file is larger than ${limits.mb} MB`);
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("labId", labId);
    form.set("templateId", templateId);
    form.set("programmeId", programmeId);
    form.set("file", file);
    try {
      const { id } = await api<{ id: string }>("/api/batches", { body: form });
      router.push(`/batches/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const select = (
    id: string,
    label: string,
    value: string,
    set: (v: string) => void,
    items: { id: string; name: string }[],
    required = true,
  ) => (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select className="input" id={id} required={required} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{required ? "Choose…" : "Use the spreadsheet column"}</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <>
      <Stepper current={labId && templateId ? 1 : 0} />
      <form onSubmit={upload} className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3">
          <h3>1. Choose</h3>
          {select(
            "labId",
            "Laboratory",
            labId,
            (v) => {
              setLabId(v);
              setTemplateId("");
              setProgrammeId("");
            },
            options.labs,
          )}
          {select(
            "templateId",
            "Template",
            templateId,
            (v) => {
              setTemplateId(v);
              setProgrammeId("");
            },
            templates.map((t) => ({ id: t.id, name: `${t.name} (v${t.version})` })),
          )}
          {select("programmeId", "Default programme (optional)", programmeId, setProgrammeId, programmes, false)}
        </section>
        <section className="card space-y-3">
          <h3>2. Upload</h3>
          <label
            htmlFor="file"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              setFile(e.dataTransfer.files[0] ?? null);
            }}
            className="block cursor-pointer rounded-xl border-2 border-dashed border-border-strong p-6 text-center"
          >
            <span className="font-semibold">{file ? file.name : "Drop a CSV or XLSX file here, or choose a file"}</span>
            <span className="help block">
              Up to {limits.mb} MB and {limits.rows} rows. The first row must hold column headings.
            </span>
            <input id="file" type="file" accept=".csv,.xlsx" className="mt-3" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <p className="flex flex-wrap gap-2">
            <a className="btn btn-sm" href={`/api/batches/sample?format=csv&templateId=${templateId}`}>
              Sample CSV
            </a>
            <a className="btn btn-sm" href={`/api/batches/sample?format=xlsx&templateId=${templateId}`}>
              Sample XLSX
            </a>
          </p>
          {error && (
            <p role="alert" className="alert alert-error">
              {error}
            </p>
          )}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Uploading…" : "Upload and map columns"}
          </button>
        </section>
      </form>
    </>
  );
}
