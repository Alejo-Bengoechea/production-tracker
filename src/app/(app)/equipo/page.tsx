import { Users } from "lucide-react";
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
import { teamRoleLabel } from "@/lib/domain/production-roles";
import { getTeamWorkload } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Equipo" };
const roleFilters = ["Admin", "TM", "PM", "LEC", "GDC", "DI", "DG", "QA"] as const;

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
  const [team, lookups] = await Promise.all([getTeamWorkload(), getLookups()]);
  const requestedRole = firstParam(params.rol);
  const productionRoles = new Map(lookups.roles.map((role) => [role.id, role]));
  const accountRoles = new Map(lookups.userRoles.map(({ id, name }) => [id, teamRoleLabel(name)]));
  const personRoles = new Map(lookups.personRoles.map(({ id, name }) => [id, teamRoleLabel(name)]));
  const roleFilter = productionRoles.get(requestedRole ?? "")?.key ?? requestedRole;
  const workload = new Map(team.members.map((member) => [member.user.id, member]));
  const members = lookups.users.filter((user) => user.kind === "account" && (!roleFilter
    || accountRoles.get(user.userRoleId ?? "") === roleFilter || productionRoles.get(user.roleId ?? "")?.key === roleFilter))
    .map((user) => workload.get(user.id) ?? {
      user, weeks: team.weeks.map((week) => ({ week, hours: 0 })),
      currentWeekHours: 0, totalHours: 0, resourceCount: 0, overdue: 0, resources: [],
    });
  const assignable = team.collaborators.map(({ person, weeks }) => ({
    ...person, weeks, role: personRoles.get(person.personRoleId ?? "") ?? person.category,
  })).filter(({ role, category }) => !roleFilter || role === roleFilter || category === roleFilter);
  const totalCapacity = members.reduce((s, m) => s + m.user.capacityHours, 0);
  const totalLoad = members.reduce((s, m) => s + m.currentWeekHours, 0);

  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Rol:</span>
        <RoleChip href="/equipo" active={!roleFilter} label="Todos" />
        {roleFilters.map((role) => (
          <RoleChip key={role} href={`/equipo?rol=${role}`} active={roleFilter === role} label={role} />
        ))}
        <span className="ml-auto text-xs text-muted-foreground tabular">
          Esta semana: {Math.round(totalLoad)} h asignadas de {totalCapacity} h de capacidad ({totalCapacity ? Math.round((totalLoad / totalCapacity) * 100) : 0}%)
        </span>
      </div>

      <SectionCard
        title="Mapa de carga"
        description="Horas estimadas de las etapas abiertas, repartidas por días laborables planificados. Las tareas vencidas se imputan a la semana actual."
      >
        <WorkloadHeatmap weeks={team.weeks}
          members={members.map((member) => ({
            ...member, role: accountRoles.get(member.user.userRoleId ?? "") ?? productionRoles.get(member.user.roleId ?? "")?.key,
          }))}
          collaborators={assignable.map((person) => ({ user: person, weeks: person.weeks, role: person.role }))} />
      </SectionCard>

      <h2 className="text-sm font-semibold">Usuarios de Netex</h2>
      {!members.length && <p className="text-sm text-muted-foreground">Sin usuarios para este rol.</p>}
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
                    {accountRoles.get(m.user.userRoleId ?? "") ?? role?.key ?? "Sin rol"} · {m.user.capacityHours} h/sem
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
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Asignados", m.resourceCount],
                    ["Retrasados", m.overdue],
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
                  resources={m.resources.slice(0, 5)}
                  today={team.today}
                  programs={lookups.programs}
                  emptyText="Sin challenges activos asignados."
                />
                {m.resources.length > 5 && (
                  <Link
                    href={`/recursos?responsable=${m.user.id}&cerrados=ocultar`}
                    className="block border-t px-4 py-2 text-center text-xs text-muted-foreground hover:bg-subtle hover:text-foreground"
                  >
                    Ver los {m.resources.length} encargos →
                  </Link>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <SectionCard title="Personas asignables">
        {assignable.length ? <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {assignable.map((person) => <li key={person.id} className="flex min-w-0 items-center gap-2 rounded-md border px-3 py-2">
            <UserAvatar user={person} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm">{person.name}</span>
            <span className="text-xs text-muted-foreground">{person.role}</span>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">Sin personas asignables para este rol.</p>}
      </SectionCard>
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
