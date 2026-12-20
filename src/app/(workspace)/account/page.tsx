import { AccountForms } from "@/components/account-forms";
import { PageHeader } from "@/components/ui";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor();
  return (
    <>
      <PageHeader title="Account settings" description={`${actor.name} · ${actor.email}`} />
      <div className="grid max-w-md gap-4">
        <AccountForms loginId={actor.email} canChangeId={actor.role === "SUPER_ADMIN"} />
      </div>
    </>
  );
}
