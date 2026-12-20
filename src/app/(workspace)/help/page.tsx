import { PageHeader } from "@/components/ui";
import { getSettings } from "@/server/settings";

export default async function Page() {
  const { supportContact } = await getSettings();
  const topics = [
    [
      "Issue one certificate",
      "Open Issue Certificate, choose your laboratory and template, fill in the student details, Preview, then confirm.",
    ],
    [
      "Generate many certificates",
      "Open Bulk Generate, upload a CSV or XLSX file (use the sample), map the columns, review every row, then confirm.",
    ],
    ["Dates", "Use YYYY-MM-DD or DD/MM/YYYY. 05/06/2026 means 5 June 2026."],
    [
      "Failed rows",
      "Open the batch, read the reason on each row and choose Retry failed rows. Already issued rows are never issued twice.",
    ],
    [
      "Mistakes on an issued certificate",
      "Ask someone with revocation permission to revoke it, then issue a new one. Certificates are never edited or deleted.",
    ],
  ];
  return (
    <>
      <PageHeader title="Help" />
      <div className="card max-w-3xl space-y-4">
        {topics.map(([title, text]) => (
          <section key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </section>
        ))}
        <p className="text-ink-muted">{supportContact ? `Support: ${supportContact}` : "Contact your system administrator for support."}</p>
      </div>
    </>
  );
}
