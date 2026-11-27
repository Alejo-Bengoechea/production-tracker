import { AlertTriangle, CheckCircle2, Clock3, Inbox, ListTodo } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadLabel, LoadMeter, StatTile } from "@/components/charts/charts";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskList } from "@/components/work/task-list";
import { getCurrentUser, hasAccess } from "@/server/auth";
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
  const overdue = [...work.inProgress, ...work.upcoming].filter((t) => t.plannedEnd && t.plannedEnd < work.today).length;
  const canEdit = hasAccess(user, "editor");
  const role = lookups.roles.find((r) => r.id === user.roleId);

  return (
    <div className="mx-auto grid max-w-5xl gap-4 p-6">
      <div className="flex items-center gap-3">
        <UserAvatar user={user} size="xl" />
        <div>
          <h2 className="text-lg font-semibold">{user.name}</h2>
          <p className="text-sm text-muted-foreground">
            {role ? `${role.key} · ${role.name}` : "Sin rol de producción"} · {work.resourcesAsOwner.length} recursos activos a tu cargo
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="En curso" icon={<Clock3 className="size-3.5" />} value={work.inProgress.length} hint="Etapas que estás produciendo" />
        <StatTile label="Próximas" icon={<ListTodo className="size-3.5" />} value={work.upcoming.length} hint="Etapas pendientes asignadas" />
        <StatTile label="Retrasadas" icon={<AlertTriangle className="size-3.5 text-viz-critical" />} value={overdue} hint="Fin de etapa ya vencido" />
        <StatTile label="Completadas (7 días)" icon={<CheckCircle2 className="size-3.5 text-viz-good" />} value={work.done.length} hint="Etapas cerradas por ti" />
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

      <SectionCard title="En curso" description="Completa una etapa para pasar el recurso a la siguiente" bodyClassName="p-0">
        <TaskList tasks={work.inProgress} today={work.today} programs={lookups.programs} canEdit={canEdit} emptyText="No tienes etapas en curso." />
      </SectionCard>
      <SectionCard title="Próximas" description="Ordenadas por fin de etapa planificado" bodyClassName="p-0">
        <TaskList tasks={work.upcoming} today={work.today} programs={lookups.programs} canEdit={canEdit} emptyText="No tienes etapas pendientes." />
      </SectionCard>
      <SectionCard title="Completadas en los últimos 7 días" bodyClassName="p-0">
        <TaskList tasks={work.done} today={work.today} programs={lookups.programs} canEdit={false} emptyText="Nada completado esta semana todavía." />
      </SectionCard>
    </div>
  );
}
