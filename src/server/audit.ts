import type { Prisma } from "@prisma/client";
import { db } from "./db";

export function audit(
  entry: {
    actorId?: string | null;
    action: string;
    entity: string;
    entityId?: string;
    labId?: string | null;
    metadata?: Prisma.InputJsonValue;
  },
  tx: Prisma.TransactionClient = db,
) {
  return tx.auditLog.create({ data: entry });
}
