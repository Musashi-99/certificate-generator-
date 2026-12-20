import { z } from "zod";
import { env } from "@/lib/env";
import { badRequest } from "@/server/errors";
import { route } from "@/server/http";
import { cancelBatch, confirmBatch, emailBatch, retryFailed, validateBatch } from "@/server/services/batches";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("validate"), mapping: z.record(z.string(), z.string()), requireEmail: z.boolean().default(false) }),
  z.object({
    action: z.literal("confirm"),
    includeDuplicates: z.boolean().default(false),
    sendEmail: z.boolean().default(false),
    qr: z.boolean().optional(),
  }),
  z.object({ action: z.literal("retry") }),
  z.object({ action: z.literal("email") }),
  z.object({ action: z.literal("cancel") }),
]);

export const POST = route(
  { auth: "user", body, limit: { name: "batch-action", max: 60, seconds: 60 } },
  async ({ actor, body, params }) => {
    switch (body.action) {
      case "validate":
        await validateBatch(actor, params.id, body.mapping, { requireEmail: body.requireEmail });
        return;
      case "confirm":
        if (body.sendEmail && !env.emailEnabled) throw badRequest("Email delivery is not configured");
        return confirmBatch(actor, params.id, { includeDuplicates: body.includeDuplicates, sendEmail: body.sendEmail, qr: body.qr });
      case "email":
        return emailBatch(actor, params.id);
      case "retry":
        return retryFailed(actor, params.id);
      case "cancel":
        return cancelBatch(actor, params.id);
    }
  },
);
