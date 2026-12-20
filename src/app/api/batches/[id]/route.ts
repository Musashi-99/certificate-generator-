import { verificationUrl } from "@/lib/certificate-number";
import { env } from "@/lib/env";
import { layoutSchema } from "@/lib/layout";
import { db } from "@/server/db";
import { hasQrField, mayChooseQr, qrDefaultFor } from "@/server/qr";
import { getSettings } from "@/server/settings";
import { route } from "@/server/http";
import { batchColumns, getBatch } from "@/server/services/batches";

export const GET = route({ auth: "user" }, async ({ actor, params }) => {
  const batch = await getBatch(actor, params.id);
  const [rows, columns] = await Promise.all([
    db.batchRow.findMany({
      where: { batchId: batch.id },
      orderBy: { rowNumber: "asc" },
      select: {
        id: true,
        rowNumber: true,
        raw: true,
        data: true,
        status: true,
        errors: true,
        certificate: { select: { id: true, certificateNumber: true } },
      },
    }),
    batchColumns(batch.templateId),
  ]);
  const settings = await getSettings();
  const layout = layoutSchema.parse(batch.template.layout);
  return {
    qr: {
      choosable: mayChooseQr(actor, settings) && hasQrField(layout),
      enabled: batch.qrEnabled ?? qrDefaultFor(batch.template, layout, settings),
    },
    batch: {
      id: batch.id,
      status: batch.status,
      fileName: batch.fileName,
      lab: batch.lab.name,
      template: batch.template.name,
      templateId: batch.templateId,
      headers: batch.headers,
      mapping: batch.mapping,
      totalRows: batch.totalRows,
      validRows: batch.validRows,
      invalidRows: batch.invalidRows,
      duplicateRows: batch.duplicateRows,
      issuedRows: batch.issuedRows,
      failedRows: batch.failedRows,
      createdAt: batch.createdAt,
      isOwner: batch.createdById === actor.id,
    },
    columns,
    rows: rows.map((r) => ({
      ...r,
      certificate: r.certificate && {
        ...r.certificate,
        verificationUrl: verificationUrl(env.baseUrl, r.certificate.certificateNumber),
      },
    })),
  };
});
