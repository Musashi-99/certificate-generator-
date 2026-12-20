import { Worker } from "bullmq";
import { env } from "@/lib/env";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { BATCH_QUEUE, connection, EMAIL_QUEUE, queue } from "@/server/queue";
import { redis } from "@/server/redis";
import { processRow, recoverBatches } from "@/server/services/batches";
import { deliverEmail } from "@/server/services/email";

const options = { connection: connection(), prefix: env.queuePrefix };

const workers = [
  new Worker(BATCH_QUEUE, async (job) => processRow(job.data.rowId, job.attemptsMade + 1 >= (job.opts.attempts ?? 1)), {
    ...options,
    concurrency: env.workerConcurrency,
  }),
  new Worker(EMAIL_QUEUE, async (job) => deliverEmail(job.data.deliveryId), { ...options, concurrency: 2 }),
];

for (const worker of workers) {
  worker.on("failed", (job, error) => log("warn", "job_failed", { queue: worker.name, jobId: job?.id, error: error.message }));
  worker.on("error", (error) => log("error", "worker_error", { error: error.message }));
}

// Heartbeat read by /api/health.
const beat = () =>
  redis()
    .set(`${env.queuePrefix}:worker-heartbeat`, Date.now(), "EX", 60)
    .catch(() => {});
await beat();
const timer = setInterval(beat, 15_000);
await recoverBatches();
// If jobs were lost (for example Redis was down at confirmation), queue the waiting rows again.
const recovery = setInterval(async () => {
  const counts = await queue(BATCH_QUEUE).getJobCounts("waiting", "active", "delayed");
  if (!Object.values(counts).some(Boolean)) await recoverBatches();
}, 60_000);
log("info", "worker_ready", { concurrency: env.workerConcurrency });

async function shutdown() {
  clearInterval(timer);
  clearInterval(recovery);
  await Promise.all(workers.map((w) => w.close()));
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
