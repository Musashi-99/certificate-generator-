import { toDbDate, today } from "@/lib/dates";
import { env } from "@/lib/env";
import { type Actor, batchScope, certificateScope, isSuper, labScope } from "../authz";
import { db } from "../db";

/** Every dashboard number comes from these queries. */
export async function dashboard(actor: Actor) {
  const scope = certificateScope(actor);
  const issued = { ...scope, status: "ISSUED" as const };
  const monthStart = toDbDate(`${today(env.timezone).slice(0, 7)}-01`);
  const trendStart = new Date(monthStart);
  trendStart.setUTCMonth(trendStart.getUTCMonth() - 5);

  const [total, thisMonth, processing, failedRows, failedSingles, recent, batches, byProgramme, byLab, dates] = await Promise.all([
    db.certificate.count({ where: issued }),
    db.certificate.count({ where: { ...issued, issueDate: { gte: monthStart } } }),
    db.batch.count({ where: { ...batchScope(actor), status: "PROCESSING" } }),
    db.batchRow.count({ where: { status: "FAILED", batch: batchScope(actor) } }),
    db.certificate.count({ where: { ...scope, status: "FAILED", batchId: null } }),
    db.certificate.findMany({ where: scope, orderBy: { createdAt: "desc" }, take: 8, include: { lab: true } }),
    db.batch.findMany({ where: batchScope(actor), orderBy: { createdAt: "desc" }, take: 5, include: { lab: true } }),
    db.certificate.groupBy({ by: ["programmeName"], where: issued, _count: { _all: true } }),
    db.certificate.groupBy({ by: ["labId"], where: issued, _count: { _all: true } }),
    db.certificate.groupBy({ by: ["issueDate"], where: { ...issued, issueDate: { gte: trendStart } }, _count: { _all: true } }),
  ]);

  const labs = await db.lab.findMany({ where: { id: { in: byLab.map((l) => l.labId) } } });
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(trendStart);
    d.setUTCMonth(d.getUTCMonth() + i);
    const month = d.toISOString().slice(0, 7);
    return {
      name: month,
      value: dates.filter((x) => x.issueDate.toISOString().startsWith(month)).reduce((sum, x) => sum + x._count._all, 0),
    };
  });

  const admin =
    actor.role === "PROFESSOR"
      ? null
      : {
          activeLabs: await db.lab.count({
            where: { active: true, ...(isSuper(actor) ? {} : { id: { in: actor.labs.map((l) => l.labId) } }) },
          }),
          activeProfessors: await db.user.count({
            where: { role: "PROFESSOR", status: "ACTIVE", ...(isSuper(actor) ? {} : { labs: { some: labScope(actor) } }) },
          }),
          activeTemplates: await db.template.count({ where: { ...labScope(actor), status: "ACTIVE" } }),
          audit: await db.auditLog.findMany({ where: labScope(actor), orderBy: { createdAt: "desc" }, take: 8 }),
        };

  return {
    total,
    thisMonth,
    processing,
    attention: failedRows + failedSingles,
    recent,
    batches,
    trend,
    byProgramme: byProgramme
      .map((p) => ({ name: p.programmeName, value: p._count._all }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
    byLab: byLab.map((l) => ({ name: labs.find((x) => x.id === l.labId)?.name ?? "", value: l._count._all })),
    admin,
  };
}

/** Lab administrators see lookups of their own laboratories; unknown numbers belong to no laboratory. */
export async function verificationActivity(actor: Actor) {
  const where = labScope(actor);
  const [groups, recent] = await Promise.all([
    db.verificationEvent.groupBy({
      by: ["result"],
      where: { ...where, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      _count: true,
    }),
    db.verificationEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return { totals: Object.fromEntries(groups.map((g) => [g.result, g._count])) as Record<string, number>, recent };
}
