import { env } from "@/lib/env";
import { AppError } from "./errors";
import { log } from "./log";
import { redis } from "./redis";

/** Fixed-window limiter shared by every app instance through Redis. */
export async function rateLimit(name: string, key: string, max: number, windowSeconds: number) {
  const bucket = `${env.queuePrefix}:rl:${name}:${key}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
  let count: number;
  try {
    const result = await redis().multi().incr(bucket).expire(bucket, windowSeconds).exec();
    count = Number(result?.[0]?.[1] ?? 0);
  } catch {
    log("error", "rate_limit_unavailable", { name });
    throw new AppError(503, "UNAVAILABLE", "Service temporarily unavailable");
  }
  if (count > max) throw new AppError(429, "RATE_LIMITED", "Too many requests. Please wait and try again.");
}
