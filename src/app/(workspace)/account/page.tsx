import { ApiForm } from "@/components/api-form";
import { PageHeader } from "@/components/ui";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor();
  return (
    <>
      <PageHeader title="Account settings" description={`${actor.name} · ${actor.email}`} />
      <section className="card max-w-md">
        <h3 className="mb-3">Change password</h3>
        <ApiForm
          url="/api/auth/password"
          submitLabel="Change password"
          success="Password changed"
          fields={[
            { name: "current", label: "Current password", type: "password", required: true },
            { name: "password", label: "New password", type: "password", required: true, help: "At least 12 characters" },
          ]}
        />
      </section>
    </>
  );
}
