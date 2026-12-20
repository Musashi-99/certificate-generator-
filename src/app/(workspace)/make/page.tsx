import Link from "next/link";
import { QuickMake } from "@/components/quick-make";
import { PageHeader } from "@/components/ui";
import { issueOptions } from "@/server/services/options";
import { pageActor } from "@/server/session";

export default async function Page() {
  const options = await issueOptions(await pageActor());
  return (
    <>
      <PageHeader title="Make Certificates" description="Pick a template, add names, press one button.">
        <Link className="btn btn-sm" href="/issue">
          One student with preview
        </Link>
        <Link className="btn btn-sm" href="/bulk">
          Spreadsheet (XLSX) upload
        </Link>
      </PageHeader>
      <QuickMake options={options} />
    </>
  );
}
