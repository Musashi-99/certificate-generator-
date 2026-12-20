type Level = "info" | "warn" | "error";

/** Structured JSON logs. Callers must not pass passwords, tokens or student details. */
export function log(level: Level, event: string, data: Record<string, unknown> = {}) {
  if (process.env.LOG_SILENT === "1") return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...data });
  (level === "error" ? console.error : console.log)(line);
}
