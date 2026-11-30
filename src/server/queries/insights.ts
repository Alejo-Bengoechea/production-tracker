import "server-only";
import { and, desc, eq, gte, inArray, like, or, type SQL } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { computeMilestones } from "@/lib/domain/challenge-pipeline";
import { challengeAssignees, isInProduction } from "@/lib/domain/challenge-state";
import { addDaysISO, daysBetween } from "@/lib/domain/dates";
import { distributeWorkload, nextWeeks, weekStartOf } from "@/lib/domain/workload";
import { requestToday } from "../request";
import { getLookups } from "./lookups";
import { getProductionSnapshot, type ResourceRow } from "./resources";

const round1 = (n: number) => Math.round(n * 10) / 10;

// ─── Carga del equipo ────────────────────────────────────────────────────────

export const getTeamWorkload = cache(async (weeksCount: number = 8) => {
  const [{ rows, today }, lookups] = await Promise.all([getProductionSnapshot(), getLookups()]);
  const active = rows.filter((r) => isInProduction(r.productionStatus));
  const collaborators = lookups.people.filter((person) => person.category !== "client");
  const collaboratorIds = new Set(collaborators.map(({ id }) => id));

  const assignTasks = active.flatMap((r) => {
    const assignees = challengeAssignees(r.production, r.assignments);
    const assigneeIds = [...assignees.users.map((id) => `user:${id}`),
      ...assignees.people.filter((id) => collaboratorIds.has(id)).map((id) => `person:${id}`)];
    if (!assigneeIds.length) return [];
    const plannedStart = r.startDate;
    const plannedEnd = r.dueDate;
    const hoursEach = r.estimatedHours / assigneeIds.length;
    return assigneeIds.map((assigneeId) => ({ resource: r, assigneeId, estimatedHours: hoursEach, plannedStart, plannedEnd }));
  });

  const distribution = distributeWorkload(
    assignTasks.map((t) => ({
      assigneeId: t.assigneeId,
      plannedStart: t.plannedStart,
      plannedEnd: t.plannedEnd,
      estimatedHours: t.estimatedHours,
    })),
    today,
  );
  const weeks = nextWeeks(today, weeksCount);
  const currentWeek = weeks[0];
  function weeklyHours(id: string) {
    const perWeek = distribution.get(id);
    return weeks.map((week) => ({ week, hours: round1(perWeek?.get(week) ?? 0) }));
  }

  const members = lookups.users
    .filter((u) => u.kind === "account" && u.active)
    .map((user) => {
      const id = `user:${user.id}`;
      const userTasks = assignTasks.filter((t) => t.assigneeId === id);
      return {
        user,
        weeks: weeklyHours(id),
        currentWeekHours: round1(distribution.get(id)?.get(currentWeek) ?? 0),
        totalHours: round1(userTasks.reduce((sum, t) => sum + t.estimatedHours, 0)),
        overdue: userTasks.filter((t) => t.resource.dueDate && t.resource.dueDate < today).length,
        resourceCount: new Set(userTasks.map((t) => t.resource.id)).size,
        resources: userTasks
          .map((t) => t.resource)
          .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
      };
    });

  return { weeks, members, today, collaborators: collaborators.map((person) => ({ person, weeks: weeklyHours(`person:${person.id}`) })) };
});

export type TeamWorkload = Awaited<ReturnType<typeof getTeamWorkload>>;

// ─── Dashboard ───────────────────────────────────────────────────────────────

export async function getDashboard(userId: string) {
  const [{ rows, today }, lookups, team] = await Promise.all([
    getProductionSnapshot(),
    getLookups(),
    getTeamWorkload(),
  ]);
  const open = rows.filter((r) => r.state !== "archived");
  const in90 = addDaysISO(today, -90);
  const monthStart = `${today.slice(0, 7)}-01`;
  const threeDays = addDaysISO(today, 3);
  const production = rows.filter(({ productionStatus }) => isInProduction(productionStatus)).map((resource) => {
    const challenge = resource.production;
    const steps = resource.workflowStages.flatMap(({ steps }) => steps);
    const start = resource.startDate;
    const dates = computeMilestones(steps, start, challenge?.overrides);
    const defaults = computeMilestones(steps, start);
    const next = dates.findIndex(({ date }) => date !== null && date > today);
    const current = next >= 0 ? Math.max(0, next - 1) : start ? dates.length - 1 : 0;
    const deadlines = dates.flatMap(({ date }, index) => date === today ? [steps[index].name] : []);
    if (resource.dueDate === today && dates.at(-1)?.date !== today) deadlines.push("Entrega del Challenge");
    return {
      challenge, resource, deadlines,
      owner: steps[current]?.owner,
      nextDate: next >= 0 ? dates[next].date : null,
      manuallyChanged: dates.some(({ date, manual }, index) => manual && date !== defaults[index].date),
    };
  });

  const assignees = { DI: new Set<string>(), DG: new Set<string>(), QA: new Set<string>() };
  const owners = { AMZ: 0, NTX: 0, unconfigured: 0 };
  const roleKeys = new Map(lookups.roles.map(({ id, key }) => [id, key]));
  for (const { challenge, resource, owner } of production) {
    owners[owner ?? "unconfigured"]++;
    if (challenge?.diId) assignees.DI.add(`person:${challenge.diId}`);
    if (challenge?.dgId) assignees.DG.add(`person:${challenge.dgId}`);
    if (challenge?.qaId) assignees.QA.add(`person:${challenge.qaId}`);
    if (challenge?.diUserId) assignees.DI.add(`user:${challenge.diUserId}`);
    if (challenge?.dgUserId) assignees.DG.add(`user:${challenge.dgUserId}`);
    if (challenge?.qaUserId) assignees.QA.add(`user:${challenge.qaUserId}`);
    for (const [roleId, assignee] of Object.entries(resource.assignments)) {
      const role = roleKeys.get(roleId);
      if (role === "DI" || role === "DG" || role === "QA") assignees[role].add(`user:${assignee}`);
    }
  }

  const deliveries = rows.flatMap((row) => row.deliveredAt ? [{ ...row, deliveredAt: row.deliveredAt }] : []);
  const deliveredRecent = deliveries.filter((r) => r.deliveredAt >= in90);
  const withDue = deliveredRecent.filter((r) => r.dueDate);
  const onTime = withDue.filter((r) => r.deliveredAt! <= r.dueDate!);
  const cycle = deliveredRecent
    .filter((r) => r.startDate)
    .map((r) => daysBetween(r.startDate!, r.deliveredAt!));

  const kpis = {
    active: production.filter(({ challenge, resource }) => challengeAssignees(challenge, resource.assignments).users.includes(userId)).length,
    overdue: production.filter(({ manuallyChanged }) => manuallyChanged).length,
    dueInThreeDays: production.filter(({ nextDate }) => nextDate && nextDate <= threeDays).length,
    deliveredThisMonth: deliveries.filter((r) => r.deliveredAt >= monthStart).length,
    onTimeRate: withDue.length ? Math.round((onTime.length / withDue.length) * 100) : null,
    avgCycleDays: cycle.length ? Math.round(cycle.reduce((a, b) => a + b, 0) / cycle.length) : null,
  };
  const alerts = production.filter(({ deadlines }) => deadlines.length).map(({ resource, deadlines }) => ({
    id: resource.id, title: resource.title, deadlines,
  }));

  // Entregas por semana: 8 semanas pasadas (reales) + 4 futuras (planificadas).
  const weeks = nextWeeks(addDaysISO(today, -7 * 8), 13);
  const currentWeek = weekStartOf(today);
  const throughput = weeks.map((week) => ({
    week,
    isCurrent: week === currentWeek,
    isFuture: week > currentWeek,
    delivered: deliveries.filter((r) => weekStartOf(r.deliveredAt) === week).length,
    planned: open.filter((r) => r.dueDate && weekStartOf(r.dueDate) === week).length,
  }));

  const programs = lookups.programs
    .filter((p) => p.state !== "archived")
    .map((program) => {
      const items = rows.filter((r) => r.programId === program.id);
      const delivered = items.filter((r) => r.deliveredAt).length;
      return {
        program,
        client: lookups.clients.find((c) => c.id === program.clientId) ?? null,
        total: items.length,
        delivered,
        overdue: items.filter((r) => r.state !== "archived" && r.dueDate && r.dueDate < today).length,
        progress: items.length ? Math.round((delivered / items.length) * 100) : 0,
      };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total);

  const upcoming = open
    .filter((r) => r.dueDate && r.dueDate >= today)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 7);
  const overdueList = open
    .filter((r) => r.dueDate && r.dueDate < today)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 7);

  const recentActivity = await db.select().from(activities).orderBy(desc(activities.createdAt)).limit(12);

  return {
    today,
    kpis,
    owners,
    assignees: { DI: assignees.DI.size, DG: assignees.DG.size, QA: assignees.QA.size },
    throughput,
    team: team.members,
    programs,
    upcoming,
    overdueList,
    alerts,
    recentActivity,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

// ─── Mi trabajo ──────────────────────────────────────────────────────────────

export async function getMyWork(userId: string) {
  const { rows, today } = await getProductionSnapshot();
  const mine = rows.filter((r) => challengeAssignees(r.production, r.assignments).users.includes(userId));
  const weekAgo = addDaysISO(today, -7);

  return {
    today,
    active: mine
      .filter((r) => isInProduction(r.productionStatus))
      .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
    done: mine
      .filter((r) => !isInProduction(r.productionStatus) && (r.deliveredAt ?? r.production?.completedAt ?? "") >= weekAgo)
      .sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? "")),
  };
}

export type MyWork = Awaited<ReturnType<typeof getMyWork>>;

// ─── Programas ───────────────────────────────────────────────────────────────

export async function getProgramsOverview() {
  const [{ rows, today }, lookups] = await Promise.all([getProductionSnapshot(), getLookups()]);
  const stats = (items: ResourceRow[]) => {
    const delivered = items.filter((r) => r.deliveredAt).length;
    return {
      total: items.length,
      delivered,
      active: items.filter((r) => r.state === "active").length,
      overdue: items.filter((r) => r.state !== "archived" && r.dueDate && r.dueDate < today).length,
      progress: items.length ? Math.round((delivered / items.length) * 100) : 0,
      hours: round1(items.reduce((s, r) => s + r.estimatedHours, 0)),
      nextDue:
        items
          .filter((r) => r.state !== "archived" && r.dueDate && r.dueDate >= today)
          .map((r) => r.dueDate!)
          .sort()[0] ?? null,
    };
  };
  return {
    today,
    clients: lookups.clients.map((client) => ({
      client,
      stats: stats(rows.filter((r) => r.clientId === client.id)),
      programs: lookups.programs
        .filter((p) => p.clientId === client.id)
        .map((program) => ({
          program,
          challengeCount: rows.filter((r) => r.programId === program.id).length,
          stats: stats(rows.filter((r) => r.programId === program.id)),
          projects: lookups.projects
            .filter((pj) => pj.programId === program.id)
            .map((project) => ({ project, stats: stats(rows.filter((r) => r.projectId === project.id)) })),
        })),
    })),
  };
}

export async function getProgramDetail(programId: string) {
  const [{ rows, today }, lookups] = await Promise.all([getProductionSnapshot(), getLookups()]);
  const program = lookups.programs.find((p) => p.id === programId);
  if (!program) return null;
  const items = rows.filter((r) => r.programId === programId);
  return {
    today,
    program,
    client: lookups.clients.find((c) => c.id === program.clientId) ?? null,
    projects: lookups.projects.filter((p) => p.programId === programId),
    rows: items.sort((a, b) => (a.journeyOrder ?? Infinity) - (b.journeyOrder ?? Infinity)),
  };
}

// ─── Historial ───────────────────────────────────────────────────────────────

export interface ActivityFilters {
  userId?: string;
  action?: string;
  entityType?: string;
  q?: string;
  days?: number;
  limit?: number;
}

export async function listActivity(f: ActivityFilters) {
  await requestToday();
  const conditions: SQL[] = [];
  if (f.userId) conditions.push(eq(activities.userId, f.userId));
  if (f.action === "stage") {
    conditions.push(
      inArray(activities.action, ["stage_started", "stage_completed", "stage_reopened", "stage_skipped"]),
    );
  } else if (f.action) {
    conditions.push(eq(activities.action, f.action));
  }
  if (f.entityType) conditions.push(eq(activities.entityType, f.entityType));
  if (f.q) {
    const term = `%${f.q.replace(/[%_]/g, "")}%`;
    conditions.push(or(like(activities.entityLabel, term), like(activities.toValue, term), like(activities.fromValue, term))!);
  }
  if (f.days) conditions.push(gte(activities.createdAt, new Date(Date.now() - f.days * 86_400_000)));
  return db
    .select()
    .from(activities)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(activities.createdAt))
    .limit(f.limit ?? 150);
}
