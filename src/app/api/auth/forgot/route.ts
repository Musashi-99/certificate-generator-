import { z } from "zod";
import { env } from "@/lib/env";
import { route } from "@/server/http";
import { forgotPassword } from "@/server/services/users";

export const POST = route(
  { auth: "public", body: z.object({ email: z.string().max(200) }), limit: { name: "forgot", max: 5, seconds: 900 } },
  async ({ body }) => {
    await forgotPassword(body.email);
    // Same answer whether or not the account exists.
    return { emailEnabled: env.emailEnabled };
  },
);
