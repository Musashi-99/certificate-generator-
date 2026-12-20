export default function Loading() {
  return (
    <div className="p-8" role="status" aria-label="Loading">
      <div className="mb-4 h-8 w-56 animate-pulse rounded-lg bg-surface-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-surface-muted" />
    </div>
  );
}
