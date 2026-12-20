import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
import { env } from "@/lib/env";
import { badRequest } from "../errors";

export type Cell = string | number;
export type Sheet = { headers: string[]; rows: { rowNumber: number; values: Record<string, Cell> }[] };

function cellValue(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number" || typeof value === "string") return value;
  if (typeof value === "object") {
    if ("result" in value) return cellValue(value.result as ExcelJS.CellValue);
    if ("richText" in value) return value.richText.map((t) => t.text).join("");
    if ("text" in value) return String(value.text);
    return "";
  }
  return String(value);
}

async function readGrid(buffer: Buffer, fileName: string): Promise<Cell[][]> {
  const extension = fileName.toLowerCase().split(".").pop();
  const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b;
  if (extension === "xlsx" && isZip) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never).catch(() => {
      throw badRequest("The XLSX file could not be read");
    });
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];
    if (sheet.rowCount > env.maxBatchRows + 50 || sheet.columnCount > 50)
      throw badRequest(`Use at most ${env.maxBatchRows} rows and 50 columns`);
    const grid: Cell[][] = [];
    for (let r = 1; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      grid.push(Array.from({ length: sheet.columnCount }, (_, c) => cellValue(row.getCell(c + 1).value)));
    }
    return grid;
  }
  if (extension === "csv" && !isZip) {
    if (buffer.includes(0)) throw badRequest("This is not a text CSV file");
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      return parse(text, { bom: true, relax_column_count: true, max_record_size: 20_000 }) as string[][];
    } catch {
      throw badRequest("The CSV file could not be read. Save it as UTF-8 and try again.");
    }
  }
  throw badRequest("Upload a .csv or .xlsx file");
}

export async function readSheet(buffer: Buffer, fileName: string): Promise<Sheet> {
  const grid = await readGrid(buffer, fileName);
  const headers = (grid[0] ?? []).map((h, i) => String(h).trim() || `Column ${i + 1}`);
  if (!headers.length) throw badRequest("The file is empty");
  if (headers.length > 50) throw badRequest("Use at most 50 columns");
  if (new Set(headers).size !== headers.length) throw badRequest("Column headings must be unique");
  const rows = grid
    .slice(1)
    .map((line, i) => ({
      rowNumber: i + 2,
      values: Object.fromEntries(
        headers.map((h, c) => [h, typeof line[c] === "string" ? (line[c] as string).trim().slice(0, 500) : (line[c] ?? "")]),
      ),
    }))
    .filter((row) => Object.values(row.values).some((v) => v !== ""));
  if (!rows.length) throw badRequest("The file has headings but no data rows");
  if (rows.length > env.maxBatchRows) throw badRequest(`The file has ${rows.length} rows; the limit is ${env.maxBatchRows}`);
  return { headers, rows };
}

/** Stops spreadsheet applications treating exported text as a formula. */
export const safeCell = (value: unknown) => {
  const text = String(value ?? "");
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
};

export function toCsv(rows: unknown[][]) {
  return "\uFEFF" + rows.map((row) => row.map((v) => `"${safeCell(v).replace(/"/g, '""')}"`).join(",")).join("\r\n") + "\r\n";
}

export async function toXlsx(rows: unknown[][], sheetName = "Report") {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  for (const row of rows) sheet.addRow(row.map(safeCell));
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((c) => (c.width = 22));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
