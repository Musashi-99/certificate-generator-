import { z } from "zod";
import { passwordSchema, setPasswordWithToken } from "@/server/auth";
import { route } from "@/server/http";

export const POST = route(
  {
    auth: "public",
    body: z.object({ token: z.string().min(20).max(100), password: passwordSchema }),
    limit: { name: "set-password", max: 20, seconds: 900 },
  },
  async ({ body }) => setPasswordWithToken(body.token, body.password),
);
