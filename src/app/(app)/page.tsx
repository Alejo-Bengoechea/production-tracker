import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Gauge,
  Layers,
  LayoutDashboard,
  Timer,
  TriangleAlert,
} from "lucide-react";
import type { Metadata } from "next";
import { getISOWeek } from "date-fns";
import Link from "next/link";
import { Suspense } from "react";
import { BarList, LoadLabel, LoadMeter, StatTile, ThroughputChart } from "@/components/charts/charts";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { StateIcon } from "@/components/shared/icons";
import { ColorDot, DueDate, ProgressBar, SectionCard } from "@/components/shared/misc";
import { AvatarStack, UserAvatar } from "@/components/shared/user-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, fromISODate } from "@/lib/domain/dates";
import { getCurrentUser } from "@/server/auth";
import { getDashboard } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" icon={LayoutDashboard}>
      </PageHeader>
      <PageBody>
        <Suspense fallback={<DashboardSkeleton />}>
          <Dashboard />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Dashboard() {
  const user = await getCurrentUser();
  const [d, lookups] = await Promise.all([getDashboard(user.id), getLookups()]);
  const k = d.kpis;
  const userList = lookups.users.map((u) => ({ id: u.id, name: u.name, color: u.color }));
  const roleById = new Map(lookups.roles.map((r) => [r.id, r]));

  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Hola, {user.name.split(" ")[0]}</h2>
        <p className="text-sm text-muted-foreground">
          Situación de la producción a {formatDate(d.today, "EEEE d 'de' MMMM")}.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Challenges activos"
          icon={<Layers className="size-3.5" />}
          value={k.active}
          hint="Asignados a ti"
        />
        <StatTile
          label="Bloqueados"
          icon={<Clock3 className="size-3.5" />}
          value="—"
          hint="Cálculo pendiente"
        />
        <StatTile
          label="Retrasados"
          icon={<AlertTriangle className="size-3.5 text-viz-critical" />}
          value={k.overdue}
          hint="Con fechas ajustadas manualmente"
        />
        <StatTile
          label="Vencen en 3 días"
          icon={<CalendarClock className="size-3.5" />}
          value={k.dueInThreeDays}
          hint="Próxima transición de etapa"
        />
        <StatTile
          label="Entregados este mes"
          icon={<CheckCircle2 className="size-3.5 text-viz-good" />}
          value={k.deliveredThisMonth}
          hint={k.avgCycleDays !== null ? `Ciclo medio ${k.avgCycleDays} días` : "Sin entregas recientes"}
        />
        <StatTile
          label="Puntualidad (90 días)"
          icon={<Timer className="size-3.5" />}
          value={k.onTimeRate !== null ? `${k.onTimeRate}%` : "—"}
          hint="Entregas en o antes del deadline"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Pipeline por estado">
          <div className="grid gap-4">
            <div>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">Challenges en producción por responsable de etapa</h3>
              <BarList items={[
                { key: "client", label: "Cliente", value: d.owners.AMZ },
                { key: "netex", label: "Netex", value: d.owners.NTX },
                ...(d.owners.unconfigured ? [{ key: "unconfigured", label: "Flujo sin configurar", value: d.owners.unconfigured }] : []),
              ]} />
            </div>
            <div className="border-t pt-3">
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">Personas asignadas a producciones activas</h3>
              <BarList items={Object.entries(d.assignees).map(([key, value]) => ({ key, label: key, value }))} />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Alertas" description="Deadlines para revisar hoy" bodyClassName="p-0">
          {d.alerts.length ? <ul className="max-h-64 divide-y overflow-y-auto">
            {d.alerts.map(({ id, title, deadlines }) => (
              <li key={id}>
                <Link href={`/recursos/${id}`} className="block px-3 py-2 text-xs hover:bg-subtle">
                  <span className="font-medium">{title}</span>
                  <span className="mt-0.5 block text-muted-foreground">{deadlines.join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul> : <p className="px-3 py-4 text-center text-xs text-muted-foreground">Sin deadlines para revisar hoy.</p>}
        </SectionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          title="Entregas por semana"
          description="8 semanas de entregas reales y 4 de deadlines planificados"
          className="min-w-0 lg:col-span-2"
        >
          <ThroughputChart
            data={d.throughput.map((t) => ({ ...t, label: formatDate(t.week, "d MMM"), isoWeek: getISOWeek(fromISODate(t.week)) }))}
          />
        </SectionCard>

        <SectionCard
          title="Capacidad del equipo"
          description="Horas asignadas esta semana frente a la capacidad"
          action={
            <Link href="/equipo" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              Detalle <ArrowRight className="size-3" />
            </Link>
          }
        >
          <ul className="grid gap-2.5">
            {[...d.team]
              .sort((a, b) => b.currentWeekHours / b.user.capacityHours - a.currentWeekHours / a.user.capacityHours)
              .map((m) => (
                <li key={m.user.id} className="grid gap-1">
                  <div className="flex items-center gap-2">
                    <UserAvatar user={m.user} size="sm" />
                    <span className="truncate text-[13px]">{m.user.name}</span>
                    {m.user.roleId && (
                      <span className="text-[10px] font-semibold text-muted-foreground">{roleById.get(m.user.roleId)?.key}</span>
                    )}
                    <span className="ml-auto text-xs tabular">
                      {Math.round(m.currentWeekHours)}/{m.user.capacityHours} h
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pl-7">
                    <LoadMeter value={m.currentWeekHours} capacity={m.user.capacityHours} />
                    <span className="w-24 shrink-0 text-right">
                      <LoadLabel value={m.currentWeekHours} capacity={m.user.capacityHours} />
                    </span>
                  </div>
                </li>
              ))}
          </ul>
        </SectionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Progreso por programa" description="Avance medio de las etapas de sus challenges">
          <ul className="grid gap-3">
            {d.programs.map((p) => (
              <li key={p.program.id}>
                <Link href={`/programas/${p.program.id}`} className="grid gap-1 rounded-md hover:bg-subtle">
                  <div className="flex items-center gap-2 text-[13px]">
                    <ColorDot color={p.program.color} />
                    <span className="font-mono text-[11px] text-muted-foreground">{p.program.code}</span>
                    <span className="truncate">{p.program.name}</span>
                    <span className="ml-auto text-xs tabular">{p.progress}%</span>
                  </div>
                  <ProgressBar value={p.progress} />
                  <div className="flex gap-3 text-[11px] text-muted-foreground">
                    <span>{p.client && `${p.client.name} (${p.client.code})`}</span>
                    <span className="tabular">
                      {p.delivered}/{p.total} entregados
                    </span>
                    {p.overdue > 0 && (
                      <span className="inline-flex items-center gap-1 text-foreground">
                        <TriangleAlert className="size-3 text-viz-critical" /> {p.overdue} retrasados
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Próximos deadlines" bodyClassName="p-2">
          <ul className="grid grid-cols-1">
            {[...d.overdueList.slice(0, 3), ...d.upcoming].slice(0, 9).map((r) => {
              return (
                <li key={r.id}>
                  <Link href={`/recursos/${r.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-subtle">
                    <StateIcon state={r.state} />
                    <span className="w-24 shrink-0 truncate font-mono text-[11px] text-muted-foreground">{r.code}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px]">{r.title}</span>
                    <AvatarStack users={lookups.roles.map((role) => lookups.users.find((u) => u.id === r.assignments[role.id]))} size="xs" />
                    <DueDate date={r.dueDate} today={d.today} className="w-16 text-right text-xs" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </SectionCard>

        <SectionCard
          title="Actividad reciente"
          action={
            <Link href="/actividad" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              Historial <ArrowRight className="size-3" />
            </Link>
          }
        >
          <ActivityFeed entries={d.recentActivity.slice(0, 8)} users={userList} showEntity dense />
        </SectionCard>
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Gauge className="size-3" /> Los indicadores se calculan en tiempo real a partir de los challenges y la capacidad declarada de cada persona.
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-6">
      <Skeleton className="h-10 w-72" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-72" />
        ))}
      </div>
    </div>
  );
}
