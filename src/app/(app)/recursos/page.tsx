import { Layers } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { NewResourceButton } from "@/components/resources/new-resource-button";
import { Tracker } from "@/components/resources/tracker";
import type { TableGroup } from "@/components/resources/resource-table";
import { Skeleton } from "@/components/ui/skeleton";
import { defaultTimelineStart } from "@/lib/domain/workload";
import { firstParam, parseFilters, parseKanbanGroup, parseView } from "@/lib/filters";
import { getCurrentUser, hasAccess } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";
import { listResources, listStagesFor } from "@/server/queries/resources";
import { requestToday } from "@/server/request";

export const metadata: Metadata = { title: "Recursos" };

export default function ResourcesPage(props: PageProps<"/recursos">) {
  return (
    <>
      <PageHeader title="Recursos" icon={Layers}>
        <NewResourceButton />
      </PageHeader>
      <Suspense fallback={<TrackerSkeleton />}>
        <TrackerData searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function TrackerData({ searchParams }: Pick<PageProps<"/recursos">, "searchParams">) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const view = parseView(params.vista);
  const [user, lookups, rows, today] = await Promise.all([
    getCurrentUser(),
    getLookups(),
    listResources(filters),
    requestToday(),
  ]);
  const stages = view === "cronograma" || view === "calendario" ? await listStagesFor(rows.map((r) => r.id)) : [];

  const groupParam = firstParam(params.agrupar);
  const tableGroup: TableGroup =
    groupParam === "estado" || groupParam === "programa" || groupParam === "prioridad" ? groupParam : "ninguno";
  const month = firstParam(params.mes);
  const start = firstParam(params.inicio);

  return (
    <Tracker
      lookups={lookups}
      rows={rows}
      stages={stages}
      filters={filters}
      view={view}
      tableGroup={tableGroup}
      kanbanGroup={parseKanbanGroup(params.agrupar)}
      workflowId={firstParam(params.flujo) ?? null}
      month={month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7)}
      timelineStart={start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : defaultTimelineStart(today)}
      today={today}
      canEdit={hasAccess(user, "editor")}
    />
  );
}

function TrackerSkeleton() {
  return (
    <div className="flex flex-col gap-3 p-4">
      <Skeleton className="h-8 w-80" />
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: 10 }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
