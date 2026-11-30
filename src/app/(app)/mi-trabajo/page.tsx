import { AlertTriangle, CheckCircle2, Inbox, ListTodo } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadLabel, LoadMeter, StatTile } from "@/components/charts/charts";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskList } from "@/components/work/task-list";
import { getCurrentUser } from "@/server/auth";
import { getMyWork, getTeamWorkload } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Mi trabajo" };

export default function MyWorkPage() {
  return (
    <>
      <PageHeader title="Mi trabajo" icon={Inbox} />
      <PageBody>
        <Suspense fallback={<div className="grid gap-4 p-6"><Skeleton className="h-24" /><Skeleton className="h-96" /></div>}>
          <MyWorkContent />
        </Suspense>
      </PageBody>
    </>
  );
}

async function MyWorkContent() {
  const user = await getCurrentUser();
  const [work, lookups, team] = await Promise.all([getMyWork(user.id), getLookups(), getTeamWorkload()]);
  const me = team.members.find((m) => m.user.id === user.id);
  const overdue = work.active.filter((r) => r.dueDate && r.dueDate < work.today).length;
  const openHours = Math.round(work.active.reduce((sum, r) => sum + r.estimatedHours, 0));
  const role = lookups.roles.find((r) => r.id === user.roleId);

  return (
    <div className="mx-auto grid max-w-5xl gap-4 p-6">
      <div className="flex items-center gap-3">
        <UserAvatar user={user} size="xl" />
        <div>
          <h2 className="text-lg font-semibold">{user.name}</h2>
          <p className="text-sm text-muted-foreground">
            {role ? `${role.key} · ${role.name}` : "Sin rol de producción"} · {work.active.length} challenges activos a tu cargo
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Activos" icon={<ListTodo className="size-3.5" />} value={work.active.length} hint="Challenges asignados activos" />
        <StatTile label="Retrasados" icon={<AlertTriangle className="size-3.5 text-viz-critical" />} value={overdue} hint="Deadline ya vencido" />
        <StatTile label="Entregados (7 días)" icon={<CheckCircle2 className="size-3.5 text-viz-good" />} value={work.done.length} hint="Challenges entregados por ti" />
        <StatTile label="Horas abiertas" value={openHours} hint="Carga estimada de tus challenges activos" />
      </div>

      {me && (
        <div className="rounded-xl border bg-card px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">Carga de esta semana</span>
            <span className="flex items-center gap-3 text-xs tabular">
              {Math.round(me.currentWeekHours)} de {me.user.capacityHours} h
              <LoadLabel value={me.currentWeekHours} capacity={me.user.capacityHours} />
            </span>
          </div>
          <LoadMeter value={me.currentWeekHours} capacity={me.user.capacityHours} />
        </div>
      )}

      <SectionCard title="Activos" description="Ordenados por deadline" bodyClassName="p-0">
        <TaskList resources={work.active} today={work.today} programs={lookups.programs} emptyText="No tienes challenges activos asignados." />
      </SectionCard>
      <SectionCard title="Entregados en los últimos 7 días" bodyClassName="p-0">
        <TaskList resources={work.done} today={work.today} programs={lookups.programs} emptyText="Nada entregado esta semana todavía." />
      </SectionCard>
    </div>
  );
}
