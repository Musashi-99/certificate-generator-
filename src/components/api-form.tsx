"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { api } from "./api";
import { useToast } from "./toast";

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "select" | "checkbox" | "checkboxes" | "file" | "textarea" | "hidden";
  options?: { value: string; label: string }[];
  required?: boolean;
  help?: string;
  accept?: string;
  multiple?: boolean;
  /** Picks a whole folder instead of files. */
  directory?: boolean;
  defaultValue?: string | boolean | string[];
};

type Props = {
  url: string;
  method?: string;
  fields: FieldSpec[];
  submitLabel: string;
  success?: string;
  /** "labs" turns a checkbox list of lab ids into assignments; "upload" sends multipart form data. */
  transform?: "labs" | "upload";
  redirect?: string;
  inline?: boolean;
};

/** Small form bound to one API endpoint. Validation is enforced by the server. */
export function ApiForm({ url, method = "POST", fields, submitLabel, success = "Saved", transform, redirect, inline }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const defaults = Object.fromEntries(
    fields.map((f) => [f.name, f.defaultValue ?? (f.type === "checkbox" ? false : f.type === "checkboxes" ? [] : "")]),
  );
  const { register, handleSubmit, reset, formState } = useForm<Record<string, unknown>>({ defaultValues: defaults });

  const submit = handleSubmit(async (values) => {
    setError("");
    setLink("");
    let body: unknown = values;
    if (transform === "upload") {
      const form = new FormData();
      for (const [key, value] of Object.entries(values)) {
        if (value instanceof FileList) {
          // A folder picker is sent as more files, each with its path inside the folder.
          const spec = fields.find((f) => f.name === key);
          for (const file of value) {
            if (key !== "file" && !spec?.directory) form.append(key, file);
            else {
              form.append("file", file);
              form.append("paths", file.webkitRelativePath || file.name);
            }
          }
        } else form.set(key, String(value));
      }
      body = form;
    }
    if (transform === "labs") {
      const { labIds, revokeLabIds, ...rest } = values as { labIds?: string[] | false; revokeLabIds?: string[] | false };
      const revoke = revokeLabIds || [];
      body = { ...rest, labs: (labIds || []).map((labId) => ({ labId, canRevoke: revoke.includes(labId) })) };
    }
    try {
      const result = await api<{ id?: string; link?: string; emailed?: boolean }>(url, { method, body });
      toast(success);
      if (result?.link) setLink(result.link);
      if (redirect) router.push(redirect.replace("{id}", result?.id ?? ""));
      else if (method === "POST") reset();
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  });

  return (
    <form onSubmit={submit} className={inline ? "flex flex-wrap items-start gap-3" : "space-y-3"} noValidate={false}>
      {fields.map((f) => {
        const id = `${url}-${f.name}`.replace(/[^a-z0-9]+/gi, "-");
        if (f.type === "hidden") return <input key={f.name} type="hidden" {...register(f.name)} />;
        if (f.type === "checkbox") {
          return (
            <label key={f.name} className="flex items-center gap-2">
              <input type="checkbox" {...register(f.name)} /> {f.label}
            </label>
          );
        }
        if (f.type === "checkboxes") {
          return (
            <fieldset key={f.name}>
              <legend className="label">{f.label}</legend>
              <div className="flex flex-wrap gap-3">
                {f.options?.map((o) => (
                  <label key={o.value} className="flex items-center gap-2">
                    <input type="checkbox" value={o.value} {...register(f.name)} /> {o.label}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        const props = {
          id,
          className: "input",
          required: f.required,
          "aria-describedby": f.help ? `${id}-help` : undefined,
          ...register(f.name),
        };
        return (
          <div key={f.name} className={inline ? "min-w-44 flex-1" : ""}>
            <label className="label" htmlFor={id}>
              {f.label}
              {f.required && <span aria-hidden> *</span>}
            </label>
            {f.type === "select" ? (
              <select {...props}>
                <option value="">Choose…</option>
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea rows={3} {...props} />
            ) : (
              <input
                type={f.type ?? "text"}
                accept={f.accept}
                multiple={f.multiple}
                {...(f.directory ? { webkitdirectory: "" } : {})}
                {...props}
              />
            )}
            {f.help && (
              <p className="help" id={`${id}-help`}>
                {f.help}
              </p>
            )}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="alert alert-error w-full">
          {error}
        </p>
      )}
      {link && (
        <div className="alert alert-warning w-full">
          <p>Send this one-time link to the user through a trusted channel:</p>
          <input className="input mono" readOnly value={link} aria-label="One-time link" onFocus={(e) => e.target.select()} />
        </div>
      )}
      <button className={`btn btn-primary ${inline ? "mt-7 min-h-12" : ""}`} disabled={formState.isSubmitting}>
        {formState.isSubmitting ? "Working…" : submitLabel}
      </button>
    </form>
  );
}
