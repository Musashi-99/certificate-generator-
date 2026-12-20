import { route } from "@/server/http";
import { updateUser, updateUserSchema } from "@/server/services/users";

export const PATCH = route({ auth: ["SUPER_ADMIN"], body: updateUserSchema }, async ({ actor, body, params }) =>
  updateUser(actor, params.id, body),
);
