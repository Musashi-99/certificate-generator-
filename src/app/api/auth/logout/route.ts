import { logout, SESSION_COOKIE } from "@/server/auth";
import { readCookie, route } from "@/server/http";

export const POST = route({ auth: "public" }, async ({ req }) => {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await logout(token);
  return Response.json({ ok: true }, { headers: { "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` } });
});
