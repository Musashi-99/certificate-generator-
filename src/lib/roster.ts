/** Turns a pasted or loaded student list into the CSV that the batch upload already understands. */

const ALIASES: Record<string, string[]> = {
  student_name: ["studentname", "name", "fullname", "student"],
  student_email: ["studentemail", "email", "emailaddress", "mail"],
  programme_name: ["programmename", "programme", "program", "season"],
  start_date: ["startdate", "start"],
  end_date: ["enddate", "end"],
};

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Splits one line on tabs (pasted from Excel) or commas, honouring "quoted, values". */
export function splitLine(line: string): string[] {
  const separator = line.includes("\t") ? "\t" : ",";
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (line[i + 1] === '"') cell += line[++i];
      else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = "";
      quoted = true;
    } else if (char === separator) {
      cells.push(cell.trim());
      cell = "";
    } else cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

export type Roster = { headers: string[]; rows: string[][] };

/**
 * One student per line: name, then the template's own fields (such as branch), then email.
 * A first line naming a "name" column is treated as headings instead. A value left out of a line
 * takes the shared value from `defaults`. An email address is recognised wherever it appears.
 */
export function buildRoster(text: string, customKeys: string[], defaults: Record<string, string>): Roster {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.replace(/[,\t]/g, "").trim());
  const headers = ["student_name", ...customKeys, "student_email", "programme_name", "start_date", "end_date"];
  if (!lines.length) return { headers, rows: [] };

  const first = splitLine(lines[0]).map(normalise);
  const named = first.some((h) => ALIASES.student_name.includes(h));
  const columns = named
    ? headers.map((key) => first.findIndex((h) => (ALIASES[key] ?? [normalise(key)]).includes(h)))
    : headers.map((_, i) => (i <= customKeys.length + 1 ? i : -1));

  const rows = lines.slice(named ? 1 : 0).map((line) => {
    const cells = splitLine(line);
    let email = "";
    if (!named) {
      const at = cells.findIndex((c, i) => i > 0 && /^\S+@\S+\.\S+$/.test(c));
      if (at > 0) email = cells.splice(at, 1)[0];
    }
    return headers.map((key, i) => {
      const value = key === "student_email" && !named ? email : (cells[columns[i]] ?? "");
      return value || defaults[key] || "";
    });
  });
  return { headers, rows };
}

export function rosterCsv({ headers, rows }: Roster): string {
  return [headers, ...rows].map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\r\n");
}
