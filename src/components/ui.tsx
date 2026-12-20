import { AlertTriangle, CheckCircle2, Circle, Clock, type LucideIcon, XCircle } from "lucide-react";

const TONES: Record<string, [string, LucideIcon]> = {
  ISSUED: ["bg-success-soft", CheckCircle2],
  VALID: ["bg-success-soft", CheckCircle2],
  COMPLETED: ["bg-success-soft", CheckCircle2],
  ACTIVE: ["bg-success-soft", CheckCircle2],
  SENT: ["bg-success-soft", CheckCircle2],
  PENDING: ["bg-warning-soft", Clock],
  PROCESSING: ["bg-warning-soft", Clock],
  VALIDATING: ["bg-warning-soft", Clock],
  QUEUED: ["bg-warning-soft", Clock],
  READY: ["bg-warning-soft", Clock],
  INVITED: ["bg-warning-soft", Clock],
  COMPLETED_WITH_ERRORS: ["bg-warning-soft", AlertTriangle],
  DUPLICATE: ["bg-warning-soft", AlertTriangle],
  FAILED: ["bg-danger-soft", XCircle],
  REVOKED: ["bg-danger-soft", XCircle],
  INVALID: ["bg-danger-soft", XCircle],
  SUSPENDED: ["bg-danger-soft", XCircle],
  NOT_FOUND: ["bg-surface-muted", Circle],
  NOT_VALID: ["bg-warning-soft", AlertTriangle],
  INACTIVE: ["bg-surface-muted", Circle],
};
const ICON_COLOURS: Record<string, string> = {
  "bg-success-soft": "text-success",
  "bg-warning-soft": "text-warning",
  "bg-danger-soft": "text-danger",
};

export function StatusBadge({ status }: { status: string }) {
  const [tone, Icon] = TONES[status] ?? ["bg-surface-muted", Circle];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${tone}`}>
      <Icon aria-hidden className={`size-3.5 ${ICON_COLOURS[tone] ?? "text-ink-muted"}`} />
      {status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ")}
    </span>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1>{title}</h1>
        {description && <p className="mt-1 text-ink-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border-strong p-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-2 text-ink-muted">{children}</div>}
    </div>
  );
}

export function MetricCard({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <>
      <p className="text-sm font-medium text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-[2.5rem] leading-none font-semibold tabular-nums">{value}</p>
    </>
  );
  return href ? (
    <a
      href={href}
      className="card block border-t-4 border-t-primary no-underline transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift"
    >
      {body}
    </a>
  ) : (
    <div className="card border-t-4 border-t-navy">{body}</div>
  );
}
