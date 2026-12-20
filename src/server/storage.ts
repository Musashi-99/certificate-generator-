import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "@/lib/env";

/** Private object storage. Objects are only reachable through authorised route handlers. */
export interface Storage {
  put(key: string, body: Buffer | Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  stream(key: string): Promise<Readable>;
}

function safeKey(key: string) {
  if (!/^[A-Za-z0-9_\-./]+$/.test(key) || key.split("/").includes("..")) throw new Error("Unsafe storage key");
  return key;
}

const local: Storage = {
  async put(key, body) {
    const file = path.join(env.storageDir, safeKey(key));
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    await writeFile(tmp, body);
    await rename(tmp, file);
  },
  async get(key) {
    return readFile(path.join(env.storageDir, safeKey(key)));
  },
  async stream(key) {
    return createReadStream(path.join(env.storageDir, safeKey(key)));
  },
};

let client: S3Client | undefined;
function s3() {
  const c = env.s3;
  client ??= new S3Client({
    region: c.region,
    endpoint: c.endpoint,
    forcePathStyle: Boolean(c.endpoint),
    credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
  });
  return { client, bucket: c.bucket };
}

const remote: Storage = {
  async put(key, body, contentType) {
    const { client, bucket } = s3();
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: safeKey(key), Body: body, ContentType: contentType }));
  },
  async get(key) {
    const { client, bucket } = s3();
    const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: safeKey(key) }));
    return Buffer.from(await out.Body!.transformToByteArray());
  },
  async stream(key) {
    const { client, bucket } = s3();
    const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: safeKey(key) }));
    return out.Body as Readable;
  },
};

export const storage = (): Storage => (env.storageDriver === "s3" ? remote : local);
