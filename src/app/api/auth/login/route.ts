import { z } from "zod";
import { login, SESSION_COOKIE, SESSION_HOURS } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { route } from "@/server/http";

const body = z.object({ email: z.string().max(200), password: z.string().max(200) });

export const POST = route({ auth: "public", body, limit: { name: "login-client", max: 30, seconds: 900 } }, async ({ body }) => {
  await rateLimit("login-account", body.email.trim().toLowerCase(), 10, 900);
  const { token } = await login(body.email, body.password);
  const secure = process.env.APP_BASE_URL?.startsWith("https:") ? "; Secure" : "";
  return Response.json(
    { ok: true },
    { headers: { "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${secure}` } },
  );
});
