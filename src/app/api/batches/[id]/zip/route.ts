import { Readable } from "node:stream";
import { fileResponse, route } from "@/server/http";
import { batchZip } from "@/server/services/batches";

export const GET = route({ auth: "user" }, async ({ actor, params }) => {
  const { stream, fileName } = await batchZip(actor, params.id);
  return fileResponse(Readable.toWeb(stream) as ReadableStream, "application/zip", fileName);
});
