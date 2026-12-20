import { AppShell } from "@/components/app-shell";
import { db } from "@/server/db";
import { batchScope } from "@/server/authz";
import { pageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const actor = await pageActor();
  const [labs, attention] = await Promise.all([
    db.lab.findMany({ where: { id: { in: actor.labs.map((l) => l.labId) } }, select: { name: true } }),
    db.batchRow.count({ where: { status: "FAILED", batch: batchScope(actor) } }),
  ]);
  return (
    <AppShell user={{ name: actor.name, role: actor.role }} labs={labs.map((l) => l.name)} attention={attention}>
      {children}
    </AppShell>
  );
}
