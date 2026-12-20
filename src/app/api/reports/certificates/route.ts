import { fromDbDate } from "@/lib/dates";
import { db } from "@/server/db";
import { fileResponse, route } from "@/server/http";
import { certificateWhere, filterSchema } from "@/server/services/certificates";
import { toCsv, toXlsx } from "@/server/services/spreadsheet";

export const GET = route({ auth: "user" }, async ({ actor, query }) => {
  const filters = filterSchema.parse(Object.fromEntries([...query].filter(([, v]) => v)));
  const items = await db.certificate.findMany({
    where: certificateWhere(actor, filters),
    include: { lab: true },
    orderBy: { createdAt: "desc" },
    take: 10_000,
  });
  const table = [
    ["Certificate number", "Student name", "Laboratory", "Programme", "Start date", "End date", "Issue date", "Status"],
    ...items.map((c) => [
      c.certificateNumber,
      c.studentName,
      c.lab.name,
      c.programmeName,
      fromDbDate(c.startDate),
      fromDbDate(c.endDate),
      fromDbDate(c.issueDate),
      c.status,
    ]),
  ];
  return query.get("format") === "xlsx"
    ? fileResponse(
        new Uint8Array(await toXlsx(table)),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "certificates.xlsx",
      )
    : fileResponse(toCsv(table), "text/csv; charset=utf-8", "certificates.csv");
});
