import { route } from "@/server/http";
import { resendLink } from "@/server/services/users";

export const POST = route({ auth: ["SUPER_ADMIN"] }, async ({ actor, params }) => resendLink(actor, params.id));
