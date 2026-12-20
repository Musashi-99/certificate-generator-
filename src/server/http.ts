import type { Role } from "@prisma/client";
import { z } from "zod";
import { env } from "@/lib/env";
import { actorForToken, SESSION_COOKIE } from "./auth";
import type { Actor } from "./authz";
import { AppError, forbidden, unauthorized } from "./errors";
import { log } from "./log";
import { rateLimit } from "./rate-limit";

export function readCookie(req: Request, name: string) {
  const match = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return match?.slice(name.length + 1);
}

export function clientKey(req: Request) {
  if (!env.trustProxy) return "direct";
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

/** Without a trusted proxy all anonymous clients share one bucket, so that bucket is larger. */
export function limitClient(limit: { name: string; max: number; seconds: number }, key: string) {
  return rateLimit(limit.name, key, key === "direct" ? limit.max * 20 : limit.max, limit.seconds);
}

type Options<S extends z.ZodType | undefined> = {
  /** "public" skips authentication, "user" allows any signed-in role. */
  auth: "public" | "user" | Role[];
  body?: S;
  limit?: { name: string; max: number; seconds: number };
};

type Context<S, A> = {
  req: Request;
  actor: A;
  body: S extends z.ZodType ? z.infer<S> : undefined;
  params: Record<string, string>;
  query: URLSearchParams;
};

/** Wraps a route handler with CSRF, authentication, role, rate-limit, validation and safe errors. */
export function route<S extends z.ZodType | undefined = undefined, O extends Options<S>["auth"] = Options<S>["auth"]>(
  options: Options<S> & { auth: O },
  handler: (ctx: Context<S, O extends "public" ? null : Actor>) => Promise<unknown>,
) {
  return async (req: Request, segment: { params: Promise<Record<string, string>> }): Promise<Response> => {
    try {
      const mutating = !["GET", "HEAD", "OPTIONS"].includes(req.method);
      if (mutating && req.headers.get("origin") !== new URL(env.baseUrl).origin) {
        throw forbidden("Cross-site request rejected");
      }
      let actor: Actor | null = null;
      if (options.auth !== "public") {
        actor = await actorForToken(readCookie(req, SESSION_COOKIE));
        if (!actor) throw unauthorized();
        if (Array.isArray(options.auth) && !options.auth.includes(actor.role)) throw forbidden();
      }
      if (options.limit) {
        await limitClient(options.limit, actor?.id ?? clientKey(req));
      }
      let body: unknown;
      if (options.body) {
        const raw = await req.json().catch(() => {
          throw new AppError(400, "VALIDATION", "Request body must be JSON");
        });
        body = options.body.parse(raw);
      }
      const result = await handler({
        req,
        actor,
        body,
        params: (await segment?.params) ?? {},
        query: new URL(req.url).searchParams,
      } as never);
      return result instanceof Response ? result : Response.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export function errorResponse(error: unknown): Response {
  if (error instanceof z.ZodError) {
    const details = error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    const message = details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join("; ");
    return Response.json({ error: { code: "VALIDATION", message, details } }, { status: 400 });
  }
  if (error instanceof AppError) {
    return Response.json({ error: { code: error.code, message: error.message, details: error.details } }, { status: error.status });
  }
  if ((error as { code?: string }).code === "P2002") {
    return Response.json({ error: { code: "CONFLICT", message: "A record with these details already exists" } }, { status: 409 });
  }
  log("error", "unhandled_request_error", { error: error instanceof Error ? error.stack : String(error) });
  return Response.json({ error: { code: "INTERNAL", message: "Something went wrong. Please try again." } }, { status: 500 });
}

export function fileResponse(body: BodyInit | Uint8Array, contentType: string, fileName: string, inline = false) {
  return new Response(body as BodyInit, {
    headers: {
      "content-type": contentType,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${fileName.replace(/[^A-Za-z0-9._-]+/g, "_")}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

/**
 * A template can arrive as one file, a ZIP, or many files from a folder. `paths` holds the folder
 * path of each `file` entry, in order.
 */
export async function readTemplateUpload(req: Request) {
  const limit = env.maxUploadBytes * 5;
  const oversized = () => new AppError(413, "TOO_LARGE", "The files are too large");
  if (Number(req.headers.get("content-length") || 0) > limit + 1_000_000) throw oversized();
  const form = await req.formData().catch(() => {
    throw new AppError(400, "VALIDATION", "Expected a file upload");
  });
  const read = async (key: string) =>
    Promise.all(
      form
        .getAll(key)
        .filter((f): f is File => f instanceof File && f.size > 0)
        .map(async (f) => ({ path: f.name, buffer: Buffer.from(await f.arrayBuffer()) })),
    );
  const [files, assets] = await Promise.all([read("file"), read("assets")]);
  if (!files.length) throw new AppError(400, "VALIDATION", "Choose a file, folder or ZIP to upload");
  if ([...files, ...assets].reduce((sum, f) => sum + f.buffer.length, 0) > limit) throw oversized();
  const paths = form.getAll("paths").map(String);
  if (paths.length === files.length) files.forEach((f, i) => (f.path = paths[i]));
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  return { files, assets: assets.map((a) => ({ name: a.path, buffer: a.buffer })), fields };
}

export async function readUpload(req: Request) {
  if (Number(req.headers.get("content-length") || 0) > env.maxUploadBytes + 100_000) {
    throw new AppError(413, "TOO_LARGE", "File is too large");
  }
  const form = await req.formData().catch(() => {
    throw new AppError(400, "VALIDATION", "Expected a file upload");
  });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new AppError(400, "VALIDATION", "Choose a file to upload");
  if (file.size > env.maxUploadBytes) throw new AppError(413, "TOO_LARGE", "File is too large");
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  return { buffer: Buffer.from(await file.arrayBuffer()), fileName: file.name.slice(0, 150), fields };
}
