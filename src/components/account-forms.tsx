import { ApiForm } from "./api-form";

export function AccountForms({ loginId, canChangeId }: { loginId: string; canChangeId: boolean }) {
  return (
    <>
      {canChangeId && (
        <section className="card">
          <h3 className="mb-3">Change login ID</h3>
          <p className="help mb-3">
            Current ID: <span className="mono">{loginId}</span>
          </p>
          <ApiForm
            url="/api/auth/id"
            submitLabel="Change ID"
            success="Login ID changed"
            fields={[
              { name: "id", label: "New ID", required: true, help: "At least 3 characters, no spaces" },
              { name: "current", label: "Your password", type: "password", required: true },
            ]}
          />
        </section>
      )}
      <section className="card">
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
