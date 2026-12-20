import { BulkUpload } from "@/components/bulk-upload";
import { PageHeader } from "@/components/ui";
import { env } from "@/lib/env";
import { issueOptions } from "@/server/services/options";
import { pageActor } from "@/server/session";

export default async function Page() {
  const options = await issueOptions(await pageActor());
  return (
    <>
      <PageHeader title="Bulk Generate" description="Create certificates for a whole spreadsheet of students." />
      <BulkUpload options={options} limits={{ mb: env.maxUploadBytes / 1024 / 1024, rows: env.maxBatchRows }} />
    </>
  );
}
