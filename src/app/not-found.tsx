import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto mt-24 max-w-md text-center">
      <h1>Page not found</h1>
      <p className="my-3 text-ink-muted">The page does not exist or you do not have access to it.</p>
      <Link className="btn btn-primary" href="/dashboard">
        Go to overview
      </Link>
    </main>
  );
}
