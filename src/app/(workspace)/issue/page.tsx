import { IssueForm } from "@/components/issue-form";
import { PageHeader } from "@/components/ui";
import { issueOptions } from "@/server/services/options";
import { pageActor } from "@/server/session";

export default async function Page() {
  const options = await issueOptions(await pageActor());
  return (
    <>
      <PageHeader title="Issue Certificate" description="Preview first, then confirm." />
      <IssueForm options={options} />
    </>
  );
}
