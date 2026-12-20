import { env } from "@/lib/env";
import { db } from "@/server/db";
import { redis } from "@/server/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const check = async (fn: () => Promise<unknown>) =>
    fn().then(
      () => true,
      () => false,
    );
  const database = await check(() => db.$queryRaw`SELECT 1`);
  const queue = await check(() => redis().ping());
  const worker =
    queue &&
    Boolean(
      await redis()
        .get(`${env.queuePrefix}:worker-heartbeat`)
        .catch(() => null),
    );
  return Response.json({ database, queue, worker }, { status: database && queue ? 200 : 503 });
}
