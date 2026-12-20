import { AccountForms } from "@/components/account-forms";
import { ApiForm } from "@/components/api-form";
import { PageHeader } from "@/components/ui";
import { env } from "@/lib/env";
import { getSettings } from "@/server/settings";
import { pageActor } from "@/server/session";

export default async function Page() {
  const actor = await pageActor("SUPER_ADMIN");
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="System settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <ApiForm
            url="/api/settings"
            method="PATCH"
            submitLabel="Save settings"
            fields={[
              {
                name: "institutionName",
                label: "Institution name (shown on verification)",
                required: true,
                defaultValue: settings.institutionName,
              },
              { name: "supportContact", label: "Support contact", defaultValue: settings.supportContact },
              {
                name: "showDatesPublicly",
                label: "Show programme dates on the public verification page",
                type: "checkbox",
                defaultValue: settings.showDatesPublicly,
              },
              {
                name: "qrDefault",
                label: "Add a QR code to certificates by default",
                type: "checkbox",
                defaultValue: settings.qrDefault,
              },
              {
                name: "professorsMayChooseQr",
                label: "Professors may turn the QR code on or off",
                type: "checkbox",
                defaultValue: settings.professorsMayChooseQr,
              },
            ]}
          />
        </section>
        <section className="card">
          <h3 className="mb-3">Deployment configuration</h3>
          <p className="help">Set through environment variables.</p>
          <dl className="mt-2 space-y-2">
            <div>
              <dt className="label">Verification address in QR codes</dt>
              <dd className="mono break-all">{env.baseUrl}/verify/…</dd>
            </div>
            <div>
              <dt className="label">Email delivery</dt>
              <dd>{env.emailEnabled ? "Configured" : "Not configured"}</dd>
            </div>
            <div>
              <dt className="label">File storage</dt>
              <dd>{env.storageDriver === "s3" ? "S3-compatible" : "Local disk"}</dd>
            </div>
          </dl>
        </section>
        <AccountForms loginId={actor.email} canChangeId />
      </div>
    </>
  );
}
