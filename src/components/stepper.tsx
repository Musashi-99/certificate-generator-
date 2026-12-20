const STEPS = ["Choose", "Upload", "Map columns", "Validate", "Generate"];

export function Stepper({ current }: { current: number }) {
  return (
    <ol className="mb-4 flex flex-wrap gap-2" aria-label="Bulk generation steps">
      {STEPS.map((step, i) => (
        <li
          key={step}
          aria-current={i === current ? "step" : undefined}
          className={`rounded-full border px-4 py-2 text-sm font-semibold ${i === current ? "border-primary bg-primary-soft" : "border-border bg-surface"}`}
        >
          {i + 1}. {step}
          {i < current ? " ✓" : ""}
        </li>
      ))}
    </ol>
  );
}
