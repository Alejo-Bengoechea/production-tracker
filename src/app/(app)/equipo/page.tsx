import { TriangleAlert, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadLabel, LoadMeter } from "@/components/charts/charts";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ColorDot, SectionCard } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
import { WorkloadHeatmap } from "@/components/team/workload-heatmap";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskList } from "@/components/work/task-list";
import { cn } from "cn";
import { firstParam } from "@/lib/filters";
import { getCurrentUser, hasAccess } from "@/server/auth";
import { getTeamWorkload } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Equipo" };

export default function TeamPage(props: PageProps<"/equipo">) {
  return (
    <>
      <PageHeader title="Equipo y carga de trabajo" icon={Users} />
      <PageBody>
        <Suspense fallback={<div className="grid gap-4 p-6"><Skeleton className="h-80" /><Skeleton className="h-96" /></div>}>
          <TeamContent searchParams={props.searchParams} />
        </Suspense>
      </PageBody>
    </>
  );
}

async function TeamContent({ searchParams }: Pick<PageProps<"/equipo">, "searchParams">) {
  const params = await searchParams;
  const roleFilter = firstParam(params.rol);
  const [team, lookups, user] = await Promise.all([getTeamWorkload(), getLookups(), getCurrentUser()]);
  const members = team.members.filter((m) => !roleFilter || m.user.roleId === roleFilter);
  const roles = lookups.roles.map((r) => ({ id: r.id, key: r.key }));
  const totalCapacity = members.reduce((s, m) => s + m.user.capacityHours, 0);
  const totalLoad = members.reduce((s, m) => s + m.currentWeekHours, 0);

  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Rol:</span>
        <RoleChip href="/equipo" active={!roleFilter} label="Todos" />
        {lookups.roles.map((r) => (
          <RoleChip key={r.id} href={`/equipo?rol=${r.id}`} active={roleFilter === r.id} label={`${r.key} · ${r.name}`} color={r.color} />
        ))}
        <span className="ml-auto text-xs text-muted-foreground tabular">
          Esta semana: {Math.round(totalLoad)} h asignadas de {totalCapacity} h de capacidad ({totalCapacity ? Math.round((totalLoad / totalCapacity) * 100) : 0}%)
        </span>
      </div>

      <SectionCard
        title="Mapa de carga"
        description="Horas estimadas de las etapas abiertas, repartidas por días laborables planificados. Las tareas vencidas se imputan a la semana actual."
      >
        <WorkloadHeatmap members={members} weeks={team.weeks} roles={roles} />
        {team.unassignedCount > 0 && (
          <p className="mt-3 flex items-center gap-1.5 text-xs">
            <TriangleAlert className="size-3.5 text-viz-warning" />
            Hay {team.unassignedCount} etapas abiertas sin responsable. Revísalas en{" "}
            <Link href="/alertas?tipo=unassigned" className="underline underline-offset-2">
              Alertas
            </Link>
            .
          </p>
        )}
      </SectionCard>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {members.map((m) => {
          const role = lookups.roles.find((r) => r.id === m.user.roleId);
          return (
            <section key={m.user.id} className="flex flex-col rounded-xl border bg-card">
              <header className="flex items-center gap-3 border-b px-4 py-3">
                <UserAvatar user={m.user} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{m.user.name}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {role && <ColorDot color={role.color} />}
                    {role?.name ?? "Sin rol de producción"} · {m.user.capacityHours} h/sem
                  </p>
                </div>
                <LoadLabel value={m.currentWeekHours} capacity={m.user.capacityHours} />
              </header>
              <div className="grid gap-3 px-4 py-3">
                <div className="flex items-center gap-2">
                  <LoadMeter value={m.currentWeekHours} capacity={m.user.capacityHours} />
                  <span className="shrink-0 text-xs tabular">
                    {Math.round(m.currentWeekHours)}/{m.user.capacityHours} h
                  </span>
                </div>
                <dl className="grid grid-cols-4 gap-2 text-center">
                  {[
                    ["En curso", m.inProgress],
                    ["Pendientes", m.pending],
                    ["Retrasadas", m.overdue],
                    ["Horas abiertas", Math.round(m.totalHours)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-md bg-subtle py-1.5">
                      <dt className="text-[10px] text-muted-foreground">{label}</dt>
                      <dd className="text-sm font-semibold tabular">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="border-t">
                <TaskList
                  tasks={m.tasks.slice(0, 5)}
                  today={team.today}
                  programs={lookups.programs}
                  canEdit={hasAccess(user, "editor")}
                  emptyText="Sin tareas abiertas."
                />
                {m.tasks.length > 5 && (
                  <Link
                    href={`/recursos?responsable=${m.user.id}&cerrados=ocultar`}
                    className="block border-t px-4 py-2 text-center text-xs text-muted-foreground hover:bg-subtle hover:text-foreground"
                  >
                    Ver los {m.tasks.length} encargos →
                  </Link>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function RoleChip({ href, active, label, color }: { href: string; active: boolean; label: string; color?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors",
        active ? "border-primary/40 bg-primary/8 font-medium text-foreground" : "bg-background text-muted-foreground hover:text-foreground",
      )}
    >
      {color && <ColorDot color={color} />}
      {label}
    </Link>
  );
}
