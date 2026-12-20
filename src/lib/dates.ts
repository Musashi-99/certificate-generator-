export const DATE_FORMATS = ["DD MMMM YYYY", "DD/MM/YYYY", "MMMM DD, YYYY", "YYYY-MM-DD", "DD.MM.YYYY"] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function build(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  if (y < 1990 || y > 2100) return null;
  return date.toISOString().slice(0, 10);
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, Date objects and Excel serial numbers. Returns YYYY-MM-DD. */
export function parseDate(input: unknown): string | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : build(input.getUTCFullYear(), input.getUTCMonth() + 1, input.getUTCDate());
  }
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 1) return null;
    // Excel serial: day 25569 is 1970-01-01.
    return parseDate(new Date(Math.floor(input - 25569) * 86_400_000));
  }
  const text = String(input ?? "").trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (m) return build(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (m) return build(+m[3], +m[2], +m[1]);
  if (/^\d{5}$/.test(text)) return parseDate(Number(text));
  return null;
}

export function formatDate(iso: string, format: DateFormat = "DD MMMM YYYY"): string {
  const [y, m, d] = iso.split("-");
  switch (format) {
    case "DD.MM.YYYY":
      return `${d}.${m}.${y}`;
    case "DD/MM/YYYY":
      return `${d}/${m}/${y}`;
    case "MMMM DD, YYYY":
      return `${MONTHS[+m - 1]} ${d}, ${y}`;
    case "YYYY-MM-DD":
      return iso;
    default:
      return `${d} ${MONTHS[+m - 1]} ${y}`;
  }
}

export const toDbDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
export const fromDbDate = (date: Date) => date.toISOString().slice(0, 10);

export function today(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
