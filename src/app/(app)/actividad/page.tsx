import { getCurrentUser } from "@/server/auth";
import { History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFilters } from "@/components/activity/activity-filters";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { Skeleton } from "@/components/ui/skeleton";
import type { Activity } from "@/db/schema";
import { addDaysISO, formatDate, formatTimestamp } from "@/lib/domain/dates";
import { firstParam } from "@/lib/filters";
import { listActivity } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";
import { requestToday } from "@/server/request";

export const metadata: Metadata = { title: "Actividad" };

const PAGE = 150;

export default function ActivityPage(props: PageProps<"/actividad">) {
  return (
    <>
      <PageHeader title="Historial de actividad" icon={History} />
      <PageBody>
        <div className="mx-auto grid max-w-4xl gap-4 p-6">
          <Suspense fallback={<Skeleton className="h-8 w-full" />}>
            <Filters />
          </Suspense>
          <Suspense fallback={<div className="grid gap-3">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>}>
            <ActivityList searchParams={props.searchParams} />
          </Suspense>
        </div>
      </PageBody>
    </>
  );
}

async function Filters() {
  await getCurrentUser();
  const lookups = await getLookups();
  return <ActivityFilters users={lookups.users.map((u) => ({ id: u.id, name: u.name, color: u.color }))} />;
}

async function ActivityList({ searchParams }: Pick<PageProps<"/actividad">, "searchParams">) {
  await getCurrentUser();
  const params = await searchParams;
  const limit = Math.min(2000, Number(firstParam(params.limite)) || PAGE);
  const days = Number(firstParam(params.dias)) || undefined;
  const [entries, lookups, today] = await Promise.all([
    listActivity({
      userId: firstParam(params.usuario),
      action: firstParam(params.accion),
      entityType: firstParam(params.entidad),
      q: firstParam(params.q),
      days,
      limit,
    }),
    getLookups(),
    requestToday(),
  ]);
  const users = lookups.users.map((u) => ({ id: u.id, name: u.name, color: u.color }));

  // Agrupamos por día para facilitar la lectura.
  const groups = new Map<string, Activity[]>();
  for (const e of entries) {
    const day = formatTimestamp(e.createdAt, "yyyy-MM-dd");
    groups.set(day, [...(groups.get(day) ?? []), e]);
  }
  const yesterday = addDaysISO(today, -1);
  const dayLabel = (day: string) => (day === today ? "Hoy" : day === yesterday ? "Ayer" : formatDate(day, "EEEE d 'de' MMMM yyyy"));

  const more = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (typeof v === "string") more.set(k, v);
  more.set("limite", String(limit + PAGE));

  if (!entries.length) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No hay actividad con estos filtros.</p>;
  }

  return (
    <div className="grid gap-6">
      {[...groups.entries()].map(([day, list]) => (
        <section key={day}>
          <h2 className="mb-3 text-xs font-medium capitalize text-muted-foreground">{dayLabel(day)}</h2>
          <ActivityFeed entries={list} users={users} showEntity />
        </section>
      ))}
      {entries.length >= limit && (
        <Link href={`/actividad?${more.toString()}`} scroll={false} className="justify-self-center rounded-md border px-3 py-1.5 text-xs hover:bg-accent">
          Cargar más
        </Link>
      )}
    </div>
  );
}
