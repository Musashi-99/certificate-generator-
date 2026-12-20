import { Redis } from "ioredis";
import { env } from "@/lib/env";

const globals = globalThis as unknown as { redis?: Redis };

export function redis(): Redis {
  if (!globals.redis) {
    globals.redis = new Redis(env.redisUrl, { maxRetriesPerRequest: 2, enableOfflineQueue: true });
    globals.redis.on("error", () => {});
  }
  return globals.redis;
}
