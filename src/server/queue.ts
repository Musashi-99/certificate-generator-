import { Queue } from "bullmq";
import { env } from "@/lib/env";

export const BATCH_QUEUE = "batch-rows";
export const EMAIL_QUEUE = "email";

export const connection = () => ({ url: env.redisUrl });

const globals = globalThis as unknown as { queues?: Map<string, Queue> };

export function queue(name: string): Queue {
  globals.queues ??= new Map();
  let q = globals.queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection: connection(),
      prefix: env.queuePrefix,
      // Delays grow 5s..160s so a lease left by a crashed worker expires before the last attempt.
      defaultJobOptions: { attempts: 6, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: true, removeOnFail: true },
    });
    globals.queues.set(name, q);
  }
  return q;
}
