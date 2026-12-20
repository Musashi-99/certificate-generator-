"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DATE_FORMATS } from "@/lib/dates";
import { BUILTIN_KEYS, type Field, FONT_FAMILIES, isCustomKey, layoutErrors } from "@/lib/layout";
import { ActionButton } from "./action-button";
import { api } from "./api";
import { Dialog } from "./dialog";
import { useToast } from "./toast";

type Template = { id: string; name: string; status: string; width: number; height: number };

const LABELS: Record<string, string> = {
  recipient_name: "Student name",
  certificate_number: "Certificate number",
  programme_name: "Programme",
  laboratory_name: "Laboratory",
  department_name: "Department",
  start_date: "From date",
  end_date: "To date",
  issue_date: "Issue date",
  qr_code: "QR code",
  paragraph: "Paragraph",
};

const round = (n: number) => Math.round(n * 10) / 10;

function newField(key: string, label: string, page: Template): Field {
  const qr = key === "qr_code";
  const width = qr ? 80 : Math.min(360, page.width * 0.5);
  const height = qr ? 80 : key === "recipient_name" ? 48 : 24;
  const fontSize = key === "recipient_name" ? 32 : key === "certificate_number" ? 11 : 16;
  return {
    id: `${key}-${Math.random().toString(36).slice(2, 8)}`,
    key,
    label,
    x: round((page.width - width) / 2),
    y: round((page.height - height) / 2),
    width: round(width),
    height,
    font: "sans",
    bold: key === "recipient_name",
    fontSize,
    minFontSize: Math.min(8, fontSize),
    color: "#102653",
    align: "center",
    autoFit: true,
    wrap: key === "recipient_name",
    lineHeight: 1.2,
    dateFormat: "DD MMMM YYYY",
    required: false,
    ...(key === "paragraph" ? { text: "Wording with {programme_name}, from {start_date} to {end_date}.", wrap: true, height: 60 } : {}),
  };
}

export function TemplateEditor({ template, initial }: { template: Template; initial: Field[] }) {
  const router = useRouter();
  const toast = useToast();
  const editable = template.status === "DRAFT";
  const [fields, setFields] = useState(initial);
  const [past, setPast] = useState<Field[][]>([]);
  const [future, setFuture] = useState<Field[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [addKey, setAddKey] = useState("recipient_name");
  const [customLabel, setCustomLabel] = useState("");
  const [preview, setPreview] = useState("");
  const [sampleName, setSampleName] = useState("Priyadarshini Venkataraghavan Chattopadhyay");
  const [sampleProgramme, setSampleProgramme] = useState("Summer Internship");
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ id: string; mode: "move" | "resize"; x: number; y: number; start: Field; before: Field[] } | null>(null);

  // Start zoomed so the whole page width is visible.
  const fitCanvas = useCallback(
    (node: HTMLElement | null) => {
      if (node) setZoom(Math.min(1, Math.max(0.4, (node.clientWidth - 34) / template.width)));
    },
    [template.width],
  );

  const field = fields.find((f) => f.id === selected);
  const problems = layoutErrors({ fields }, template);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function remember(before: Field[]) {
    setPast((p) => [...p.slice(-49), before]);
    setFuture([]);
    setDirty(true);
  }
  function commit(next: Field[]) {
    remember(fields);
    setFields(next);
  }
  function clamp(f: Field): Field {
    const width = Math.min(Math.max(8, f.width), template.width);
    const height = Math.min(Math.max(6, f.height), template.height);
    return {
      ...f,
      width: round(width),
      height: round(height),
      x: round(Math.min(Math.max(0, f.x), template.width - width)),
      y: round(Math.min(Math.max(0, f.y), template.height - height)),
    };
  }
  const update = (id: string, patch: Partial<Field>) => commit(fields.map((f) => (f.id === id ? clamp({ ...f, ...patch }) : f)));
  const remove = (id: string) => {
    commit(fields.filter((f) => f.id !== id));
    setSelected(null);
  };

  function step(from: Field[][], setFrom: (v: Field[][]) => void, setTo: (fn: (v: Field[][]) => Field[][]) => void) {
    if (!from.length) return;
    setTo((t) => [...t, fields]);
    setFields(from[from.length - 1]);
    setFrom(from.slice(0, -1));
    setDirty(true);
  }

  function addField() {
    let key = addKey;
    let label = LABELS[key];
    if (key === "custom") {
      key = customLabel
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^[_0-9]+|_+$/g, "")
        .slice(0, 40);
      label = customLabel.trim().slice(0, 60);
      if (!key || !isCustomKey(key)) return toast("Enter a label for the custom field", "error");
    }
    if (fields.some((f) => f.key === key) && (key === "qr_code" || key === "recipient_name")) {
      return toast(`${label} is already on the template`, "error");
    }
    const added = newField(key, label, template);
    commit([...fields, added]);
    setSelected(added.id);
  }

  function onPointerDown(e: React.PointerEvent, f: Field, mode: "move" | "resize") {
    e.stopPropagation();
    setSelected(f.id);
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: f.id, mode, x: e.clientX, y: e.clientY, start: f, before: fields };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / zoom;
    const dy = (e.clientY - d.y) / zoom;
    const next =
      d.mode === "move"
        ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
        : { ...d.start, width: d.start.width + dx, height: d.start.height + dy };
    setFields((all) => all.map((f) => (f.id === d.id ? clamp(next) : f)));
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const now = fields.find((f) => f.id === d.id);
    if (now && JSON.stringify(now) !== JSON.stringify(d.start)) remember(d.before);
  }

  function onKeyDown(e: React.KeyboardEvent, f: Field) {
    if (!editable) return;
    const amount = e.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-amount, 0],
      ArrowRight: [amount, 0],
      ArrowUp: [0, -amount],
      ArrowDown: [0, amount],
    };
    if (moves[e.key]) {
      e.preventDefault();
      update(f.id, { x: f.x + moves[e.key][0], y: f.y + moves[e.key][1] });
    } else if (e.key === "Delete") {
      e.preventDefault();
      remove(f.id);
    }
  }

  async function save() {
    setBusy(true);
    try {
      await api(`/api/templates/${template.id}`, { method: "PATCH", body: { layout: { fields } } });
      setDirty(false);
      toast("Layout saved");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function showPreview() {
    setBusy(true);
    try {
      const blob = await api<Blob>(`/api/templates/${template.id}/preview`, {
        body: { layout: { fields }, values: { recipient_name: sampleName, programme_name: sampleProgramme } },
      });
      setPreview(URL.createObjectURL(blob));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const number = (label: string, key: "x" | "y" | "width" | "height" | "fontSize" | "minFontSize" | "lineHeight", stepSize = 1) =>
    field && (
      <div>
        <label className="label" htmlFor={`p-${key}`}>
          {label}
        </label>
        <input
          id={`p-${key}`}
          className="input"
          type="number"
          step={stepSize}
          disabled={!editable}
          value={field[key]}
          onChange={(e) => e.target.value !== "" && update(field.id, { [key]: Number(e.target.value) })}
        />
      </div>
    );
  const check = (label: string, key: "bold" | "autoFit" | "wrap" | "required") =>
    field && (
      <label className="flex items-center gap-2">
        <input type="checkbox" disabled={!editable} checked={field[key]} onChange={(e) => update(field.id, { [key]: e.target.checked })} />
        {label}
      </label>
    );
  const choice = (label: string, key: "font" | "align" | "dateFormat", options: readonly string[]) =>
    field && (
      <div>
        <label className="label" htmlFor={`p-${key}`}>
          {label}
        </label>
        <select
          id={`p-${key}`}
          className="input"
          disabled={!editable}
          value={field[key]}
          onChange={(e) => update(field.id, { [key]: e.target.value })}
        >
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </div>
    );

  return (
    <>
      {!editable && (
        <div className="alert alert-warning mb-4 flex flex-wrap items-center justify-between gap-2">
          <span>This version is {template.status.toLowerCase()} and cannot be changed.</span>
          <ActionButton
            url={`/api/templates/${template.id}/action`}
            body={{ action: "version" }}
            label="Create new version"
            redirect="/templates/{id}"
            success="Draft version ready"
          />
        </div>
      )}
      <div className="card mb-4 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Editor tools">
        <button type="button" className="btn btn-sm" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))}>
          −
        </button>
        <span className="w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" className="btn btn-sm" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.4, z + 0.2))}>
          +
        </button>
        <button type="button" className="btn btn-sm" disabled={!past.length} onClick={() => step(past, setPast, setFuture)}>
          Undo
        </button>
        <button type="button" className="btn btn-sm" disabled={!future.length} onClick={() => step(future, setFuture, setPast)}>
          Redo
        </button>
        {editable && (
          <button type="button" className="btn btn-sm btn-primary" disabled={busy || problems.length > 0} onClick={save}>
            Save layout
          </button>
        )}
        <span className="help">{dirty ? "Unsaved changes" : "Saved"}</span>
        <label className="ml-auto flex items-center gap-2 text-xs">
          Sample name
          <input className="input w-56" value={sampleName} onChange={(e) => setSampleName(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-xs">
          Programme
          <select className="input w-44" value={sampleProgramme} onChange={(e) => setSampleProgramme(e.target.value)}>
            <option>Summer Internship</option>
            <option>Winter Internship</option>
          </select>
        </label>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={showPreview}>
          Preview
        </button>
      </div>
      {problems.length > 0 && (
        <p role="alert" className="alert alert-error mb-4">
          {problems.join("; ")}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_260px]">
        <section className="card">
          <h3 className="mb-2">Fields</h3>
          <ul className="mb-4 space-y-1">
            {fields.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className={`btn btn-sm w-full justify-start ${f.id === selected ? "border-primary bg-primary-soft" : ""}`}
                  onClick={() => setSelected(f.id)}
                >
                  {f.label}
                </button>
              </li>
            ))}
            {!fields.length && <li className="help">No fields yet.</li>}
          </ul>
          {editable && (
            <div className="space-y-2">
              <label className="label" htmlFor="add-key">
                Add field
              </label>
              <select id="add-key" className="input" value={addKey} onChange={(e) => setAddKey(e.target.value)}>
                {[...BUILTIN_KEYS, "department_name", "paragraph"].map((k) => (
                  <option key={k} value={k}>
                    {LABELS[k]}
                  </option>
                ))}
                <option value="custom">Custom text…</option>
              </select>
              {addKey === "custom" && (
                <input
                  className="input"
                  aria-label="Custom field label"
                  placeholder="Field label"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                />
              )}
              <button type="button" className="btn btn-sm w-full" onClick={addField}>
                Add
              </button>
            </div>
          )}
        </section>

        <section ref={fitCanvas} className="overflow-auto rounded-2xl border border-border bg-surface-muted p-4" aria-label="Page canvas">
          <div
            className="relative mx-auto bg-white shadow"
            style={{ width: template.width * zoom, height: template.height * zoom }}
            onPointerDown={() => setSelected(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/templates/${template.id}/background`}
              alt="Template artwork"
              draggable={false}
              className="pointer-events-none absolute inset-0 size-full"
            />
            {fields.map((f) => (
              <div
                key={f.id}
                role="button"
                tabIndex={0}
                aria-label={`${f.label} field. Arrow keys move it.`}
                aria-pressed={f.id === selected}
                className={`absolute flex touch-none items-center overflow-hidden border ${f.id === selected ? "border-primary bg-primary/20" : "border-info border-dashed bg-info/10"} ${editable ? "cursor-move" : ""}`}
                style={{
                  left: f.x * zoom,
                  top: f.y * zoom,
                  width: f.width * zoom,
                  height: f.height * zoom,
                  justifyContent: f.align === "left" ? "flex-start" : f.align === "right" ? "flex-end" : "center",
                }}
                onPointerDown={(e) => onPointerDown(e, f, "move")}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onFocus={() => setSelected(f.id)}
                onKeyDown={(e) => onKeyDown(e, f)}
              >
                <span
                  className="truncate px-1"
                  style={{ fontSize: Math.min(f.fontSize, f.height * 0.8) * zoom, color: f.color, lineHeight: 1 }}
                >
                  {f.label}
                </span>
                {editable && f.id === selected && (
                  <span
                    aria-hidden
                    className="absolute right-0 bottom-0 size-3 cursor-nwse-resize bg-primary"
                    onPointerDown={(e) => onPointerDown(e, f, "resize")}
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h3 className="mb-2">Properties</h3>
          {!field ? (
            <p className="help">Select a field to edit it.</p>
          ) : (
            <div className="space-y-3">
              <p className="help">Positions and sizes are in points from the top-left corner.</p>
              <div className="grid grid-cols-2 gap-2">
                {number("X", "x")}
                {number("Y", "y")}
                {number("Width", "width")}
                {number("Height", "height")}
              </div>
              {field.key !== "qr_code" && (
                <>
                  {field.text !== undefined && (
                    <>
                      <div>
                        <label className="label" htmlFor="p-text">
                          Wording
                        </label>
                        <textarea
                          id="p-text"
                          className="input"
                          rows={5}
                          maxLength={1000}
                          disabled={!editable}
                          value={field.text}
                          onChange={(e) => update(field.id, { text: e.target.value })}
                        />
                        <p className="help">
                          Use {"{recipient_name}"}, {"{programme_name}"}, {"{start_date}"}, {"{end_date}"} or your own, such as {"{branch}"}
                          .
                        </p>
                      </div>
                      <div>
                        <label className="label" htmlFor="p-accent">
                          Colour of filled-in values
                        </label>
                        <input
                          id="p-accent"
                          type="color"
                          className="input"
                          disabled={!editable}
                          value={field.accentColor ?? field.color}
                          onChange={(e) => update(field.id, { accentColor: e.target.value })}
                        />
                      </div>
                    </>
                  )}
                  {choice("Font", "font", FONT_FAMILIES)}
                  <div className="grid grid-cols-2 gap-2">
                    {number("Size", "fontSize", 0.5)}
                    {number("Min size", "minFontSize", 0.5)}
                  </div>
                  <div>
                    <label className="label" htmlFor="p-color">
                      Colour
                    </label>
                    <input
                      id="p-color"
                      type="color"
                      className="input"
                      disabled={!editable}
                      value={field.color}
                      onChange={(e) => update(field.id, { color: e.target.value })}
                    />
                  </div>
                  {choice("Alignment", "align", ["left", "center", "right"])}
                  {number("Line height", "lineHeight", 0.1)}
                  {check("Bold", "bold")}
                  {check("Shrink to fit", "autoFit")}
                  {check("Wrap onto several lines", "wrap")}
                  {(field.key.endsWith("_date") || field.text !== undefined) && choice("Date format", "dateFormat", DATE_FORMATS)}
                  {isCustomKey(field.key) && field.text === undefined && check("Required when issuing", "required")}
                </>
              )}
              {editable && (
                <button type="button" className="btn btn-sm w-full" onClick={() => remove(field.id)}>
                  Delete field
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {editable && (
        <section className="card mt-4">
          <h3 className="mb-2">Activate</h3>
          <label className="mb-3 flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
            The institution has approved this artwork, its wording and its signatures for issuing certificates.
          </label>
          {dirty ? (
            <p className="help">Save the layout before activating.</p>
          ) : (
            approved && (
              <ActionButton
                url={`/api/templates/${template.id}/action`}
                body={{ action: "activate", institutionApproved: true }}
                label="Activate this version"
                className="btn btn-primary"
                success="Template activated"
              />
            )
          )}
        </section>
      )}

      <Dialog
        open={Boolean(preview)}
        onClose={() => {
          URL.revokeObjectURL(preview);
          setPreview("");
        }}
        title="Preview"
        wide
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview} alt="Watermarked sample certificate" className="w-full border border-border" />
        <form method="dialog" className="mt-3 flex justify-end">
          <button className="btn">Close</button>
        </form>
      </Dialog>
    </>
  );
}
