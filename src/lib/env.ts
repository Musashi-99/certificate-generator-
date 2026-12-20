import path from "node:path";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const env = {
  get baseUrl() {
    return required("APP_BASE_URL").replace(/\/+$/, "");
  },
  get timezone() {
    return process.env.APP_TIMEZONE || "Asia/Kolkata";
  },
  get redisUrl() {
    return required("REDIS_URL");
  },
  get storageDriver() {
    return process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
  },
  get storageDir() {
    return path.resolve(process.env.STORAGE_LOCAL_DIR || ".storage");
  },
  get s3() {
    return {
      endpoint: process.env.STORAGE_ENDPOINT || undefined,
      region: process.env.STORAGE_REGION || "us-east-1",
      bucket: required("STORAGE_BUCKET"),
      accessKeyId: required("STORAGE_ACCESS_KEY_ID"),
      secretAccessKey: required("STORAGE_SECRET_ACCESS_KEY"),
    };
  },
  get smtpUrl() {
    return process.env.SMTP_URL || "";
  },
  get emailFrom() {
    return process.env.EMAIL_FROM || "";
  },
  get emailEnabled() {
    return Boolean(process.env.SMTP_URL && process.env.EMAIL_FROM);
  },
  get trustProxy() {
    return process.env.TRUST_PROXY === "1";
  },
  get maxUploadBytes() {
    return Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024;
  },
  get maxBatchRows() {
    return Number(process.env.MAX_BATCH_ROWS || 1000);
  },
  get workerConcurrency() {
    return Number(process.env.WORKER_CONCURRENCY || 3);
  },
  get queuePrefix() {
    return process.env.QUEUE_PREFIX || "certs";
  },
};
