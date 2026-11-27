import "server-only";
import { and, desc, eq, gte, inArray, like, or, type SQL } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { CLOSED_CATEGORIES } from "@/lib/constants";
import { computeAlerts } from "@/lib/domain/alerts";
import { addDaysISO, daysBetween } from "@/lib/domain/dates";
import { distributeWorkload, nextWeeks, weekStartOf } from "@/lib/domain/workload";
import { requestToday } from "../request";
import { getSettings } from "../services/settings";
import { getLookups } from "./lookups";
import { getProductionSnapshot, type ResourceRow, type StageSegment } from "./resources";

const round1 = (n: number) => Math.round(n * 10) / 10;
const isOpen = (r: Pick<ResourceRow, "statusCategory">) => !CLOSED_CATEGORIES.includes(r.statusCategory);

// ─── Carga del equipo ────────────────────────────────────────────────────────

export const getTeamWorkload = cache(async (weeksCount: number = 8) => {
  const [{ rows, stages, today }, lookups] = await Promise.all([getProductionSnapshot(), getLookups()]);
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const openTasks = stages.filter(
    (s) =>
      (s.state === "pending" || s.state === "in_progress") &&
      rowById.has(s.resourceId) &&
      isOpen(rowById.get(s.resourceId)!),
  );
  const distribution = distributeWorkload(openTasks, today);
  const weeks = nextWeeks(today, weeksCount);
  const currentWeek = weeks[0];

  const members = lookups.users
    .filter((u) => u.active && u.capacityHours > 0)
    .map((user) => {
      const tasks = openTasks.filter((t) => t.assigneeId === user.id);
      const perWeek = distribution.get(user.id);
      return {
        user,
        weeks: weeks.map((week) => ({ week, hours: round1(perWeek?.get(week) ?? 0) })),
        currentWeekHours: round1(perWeek?.get(currentWeek) ?? 0),
        totalHours: round1(tasks.reduce((sum, t) => sum + t.estimatedHours, 0)),
        inProgress: tasks.filter((t) => t.state === "in_progress").length,
        pending: tasks.filter((t) => t.state === "pending").length,
        overdue: tasks.filter((t) => t.plannedEnd && t.plannedEnd < today).length,
        resourceCount: new Set(tasks.map((t) => t.resourceId)).size,
        tasks: tasks
          .map((t) => ({ ...t, resource: rowById.get(t.resourceId)! }))
          .sort((a, b) =>
            a.state === b.state
              ? (a.plannedEnd ?? "9999").localeCompare(b.plannedEnd ?? "9999")
              : a.state === "in_progress"
                ? -1
                : 1,
          ),
      };
    });

  const unassigned = openTasks.filter((t) => !t.assigneeId);
  return { weeks, members, unassignedCount: unassigned.length, today };
});

export type TeamWorkload = Awaited<ReturnType<typeof getTeamWorkload>>;

// ─── Alertas ─────────────────────────────────────────────────────────────────

export const getAlerts = cache(async () => {
  const [{ rows, stages, today }, settings, team] = await Promise.all([
    getProductionSnapshot(),
    getSettings(),
    getTeamWorkload(),
  ]);
  const rowById = new Map(rows.map((r) => [r.id, r]));
  return computeAlerts({
    today,
    alertDays: settings.alertDays,
    resources: rows,
    stages: stages.map((s) => ({
      resourceId: s.resourceId,
      name: s.name,
      state: s.state,
      assigneeId: s.assigneeId,
      roleId: s.roleId,
      plannedEnd: s.plannedEnd,
      isCurrent: rowById.get(s.resourceId)?.currentStageId === s.stageId,
    })),
    users: team.members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      capacityHours: m.user.capacityHours,
      currentWeekHours: m.currentWeekHours,
    })),
  });
});

// ─── Dashboard ───────────────────────────────────────────────────────────────

export async function getDashboard() {
  const [{ rows, stages, today }, lookups, team, alerts] = await Promise.all([
    getProductionSnapshot(),
    getLookups(),
    getTeamWorkload(),
    getAlerts(),
  ]);
  const open = rows.filter(isOpen);
  const openIds = new Set(open.map((r) => r.id));
  const in90 = addDaysISO(today, -90);
  const monthStart = `${today.slice(0, 7)}-01`;
  const weekEnd = addDaysISO(today, 7);

  const deliveredRecent = rows.filter(
    (r) => r.statusCategory === "completed" && r.deliveredAt && r.deliveredAt >= in90,
  );
  const withDue = deliveredRecent.filter((r) => r.dueDate);
  const onTime = withDue.filter((r) => r.deliveredAt! <= r.dueDate!);
  const cycle = deliveredRecent
    .filter((r) => r.startDate)
    .map((r) => daysBetween(r.startDate!, r.deliveredAt!));

  const kpis = {
    active: open.filter((r) => r.statusCategory !== "backlog").length,
    backlog: open.filter((r) => r.statusCategory === "backlog").length,
    inProduction: open.filter((r) => r.statusCategory === "started").length,
    inReview: open.filter((r) => r.statusCategory === "review").length,
    blocked: open.filter((r) => r.statusCategory === "blocked").length,
    overdue: open.filter((r) => r.dueDate && r.dueDate < today).length,
    dueThisWeek: open.filter((r) => r.dueDate && r.dueDate >= today && r.dueDate <= weekEnd).length,
    deliveredThisMonth: rows.filter(
      (r) => r.statusCategory === "completed" && r.deliveredAt && r.deliveredAt >= monthStart,
    ).length,
    onTimeRate: withDue.length ? Math.round((onTime.length / withDue.length) * 100) : null,
    avgCycleDays: cycle.length ? Math.round(cycle.reduce((a, b) => a + b, 0) / cycle.length) : null,
    openHours: round1(
      stages
        .filter((s) => (s.state === "pending" || s.state === "in_progress") && openIds.has(s.resourceId))
        .reduce((sum, s) => sum + s.estimatedHours, 0),
    ),
  };

  const byStatus = lookups.statuses.map((status) => ({
    status,
    count: rows.filter((r) => r.statusId === status.id).length,
  }));

  // Cuellos de botella: etapas en curso agrupadas por nombre.
  const activeStages = stages.filter((s) => s.state === "in_progress" && openIds.has(s.resourceId));
  const pendingStages = stages.filter((s) => s.state === "pending" && openIds.has(s.resourceId));
  const stageGroups = new Map<string, { name: string; color: string; items: StageSegment[]; queued: number }>();
  for (const s of activeStages) {
    const g = stageGroups.get(s.name) ?? { name: s.name, color: s.color, items: [], queued: 0 };
    g.items.push(s);
    stageGroups.set(s.name, g);
  }
  const bottlenecks = [...stageGroups.values()]
    .map((g) => {
      const ages = g.items.filter((s) => s.startedAt).map((s) => (Date.now() - s.startedAt!.getTime()) / 86_400_000);
      return {
        name: g.name,
        color: g.color,
        count: g.items.length,
        overdue: g.items.filter((s) => s.plannedEnd && s.plannedEnd < today).length,
        avgDays: ages.length ? round1(ages.reduce((a, b) => a + b, 0) / ages.length) : 0,
        hours: round1(g.items.reduce((sum, s) => sum + s.estimatedHours, 0)),
      };
    })
    .sort((a, b) => b.count - a.count || b.overdue - a.overdue);

  // Entregas por semana: 8 semanas pasadas (reales) + 4 futuras (planificadas).
  const weeks = nextWeeks(addDaysISO(today, -7 * 8), 13);
  const currentWeek = weekStartOf(today);
  const throughput = weeks.map((week) => ({
    week,
    isCurrent: week === currentWeek,
    isFuture: week > currentWeek,
    delivered: rows.filter((r) => r.deliveredAt && weekStartOf(r.deliveredAt) === week).length,
    planned: open.filter((r) => r.dueDate && weekStartOf(r.dueDate) === week).length,
  }));

  const programs = lookups.programs
    .filter((p) => p.state !== "archived")
    .map((program) => {
      const items = rows.filter((r) => r.programId === program.id && r.statusCategory !== "canceled");
      return {
        program,
        client: lookups.clients.find((c) => c.id === program.clientId) ?? null,
        total: items.length,
        delivered: items.filter((r) => r.statusCategory === "completed").length,
        overdue: items.filter((r) => isOpen(r) && r.dueDate && r.dueDate < today).length,
        progress: items.length ? Math.round(items.reduce((sum, r) => sum + r.progress, 0) / items.length) : 0,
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
    byStatus,
    bottlenecks,
    queuedStages: pendingStages.length,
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
  const { rows, stages, today } = await getProductionSnapshot();
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const mine = stages
    .filter((s) => s.assigneeId === userId && rowById.has(s.resourceId))
    .map((s) => ({ ...s, resource: rowById.get(s.resourceId)! }));
  const openMine = mine.filter((s) => isOpen(s.resource));
  const weekAgo = Date.now() - 7 * 86_400_000;
  const byEnd = (a: StageSegment, b: StageSegment) =>
    (a.plannedEnd ?? "9999").localeCompare(b.plannedEnd ?? "9999");

  return {
    today,
    inProgress: openMine.filter((s) => s.state === "in_progress").sort(byEnd),
    upcoming: openMine.filter((s) => s.state === "pending").sort(byEnd),
    done: mine
      .filter((s) => s.state === "done" && s.completedAt && s.completedAt.getTime() >= weekAgo)
      .sort((a, b) => b.completedAt!.getTime() - a.completedAt!.getTime()),
    resourcesAsOwner: rows.filter((r) => isOpen(r) && Object.values(r.assignments).includes(userId)),
  };
}

export type MyWork = Awaited<ReturnType<typeof getMyWork>>;

// ─── Programas ───────────────────────────────────────────────────────────────

export async function getProgramsOverview() {
  const [{ rows, today }, lookups] = await Promise.all([getProductionSnapshot(), getLookups()]);
  const stats = (items: ResourceRow[]) => {
    const valid = items.filter((r) => r.statusCategory !== "canceled");
    return {
      total: valid.length,
      delivered: valid.filter((r) => r.statusCategory === "completed").length,
      active: valid.filter((r) => isOpen(r) && r.statusCategory !== "backlog").length,
      overdue: valid.filter((r) => isOpen(r) && r.dueDate && r.dueDate < today).length,
      progress: valid.length ? Math.round(valid.reduce((s, r) => s + r.progress, 0) / valid.length) : 0,
      hours: round1(valid.reduce((s, r) => s + r.estimatedHours, 0)),
      nextDue:
        valid
          .filter((r) => isOpen(r) && r.dueDate && r.dueDate >= today)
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
    rows: items,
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
