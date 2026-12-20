import { BatchView } from "@/components/batch-view";
import { PageHeader } from "@/components/ui";
import { env } from "@/lib/env";
import { getBatch } from "@/server/services/batches";
import { orDeny, pageActor } from "@/server/session";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await orDeny(getBatch(await pageActor(), id));
  return (
    <>
      <PageHeader title="Batch" />
      <BatchView id={id} emailEnabled={env.emailEnabled} />
    </>
  );
}
