"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto mt-24 max-w-md text-center">
      <h1>Something went wrong</h1>
      <p className="my-3 text-ink-muted">The page could not be loaded. Nothing was changed.</p>
      <button className="btn btn-primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
