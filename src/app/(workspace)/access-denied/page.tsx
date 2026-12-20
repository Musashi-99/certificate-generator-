import Link from "next/link";
export default function Page() {
  return (
    <div className="card mx-auto max-w-md text-center">
      <h1>Access denied</h1>
      <p className="my-3 text-ink-muted">Your account does not have permission to view this page.</p>
      <Link className="btn btn-primary" href="/dashboard">
        Go to overview
      </Link>
    </div>
  );
}
