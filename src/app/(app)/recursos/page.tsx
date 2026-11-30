import { Sheet } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import type { TableGroup } from "@/components/resources/resource-table";
import { Tracker, type TrackerProps } from "@/components/resources/tracker";
import { AddChallengeButton } from "@/components/tracker/challenge-tracker";
import { Skeleton } from "@/components/ui/skeleton";
import { defaultTimelineStart } from "@/lib/domain/workload";
import { firstParam, parseFilters, parseView } from "@/lib/filters";
import { getCurrentUser, canWrite } from "@/server/auth";
import { listAvailableChallenges } from "@/server/queries/challenges";
import { getLookups } from "@/server/queries/lookups";
import { listResources } from "@/server/queries/resources";
import { getVacationOverview } from "@/server/queries/vacations";
import { requestToday } from "@/server/request";

export const metadata: Metadata = { title: "Producción" };

export default function ResourcesPage(props: PageProps<"/recursos">) {
  return (
    <Suspense fallback={<TrackerSkeleton />}>
      <TrackerData searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TrackerData({ searchParams }: Pick<PageProps<"/recursos">, "searchParams">) {
  const params = await searchParams;
  const view = parseView(params.vista);
  return (
    <>
      <PageHeader title="Producción" icon={Sheet}>
        <Suspense fallback={null}><TrackerAddAction /></Suspense>
      </PageHeader>
      <Suspense fallback={<TrackerSkeleton />}>
        <ResourceViews params={params} view={view} />
      </Suspense>
    </>
  );
}

async function ResourceViews({
  params,
  view,
}: {
  params: Awaited<PageProps<"/recursos">["searchParams"]>;
  view: TrackerProps["view"];
}) {
  const filters = parseFilters(params);
  const [user, lookups, rows, today, { byResource }] = await Promise.all([
    getCurrentUser(),
    getLookups(),
    listResources(filters, { inTracker: true }),
    requestToday(),
    getVacationOverview(),
  ]);
  const groupParam = firstParam(params.agrupar);
  const tableGroup: TableGroup =
    groupParam === "estado" || groupParam === "programa" || groupParam === "prioridad" ? groupParam : "ninguno";
  const month = firstParam(params.mes);
  const start = firstParam(params.inicio);

  return (
    <Tracker
      lookups={lookups}
      rows={rows.map((row) => ({ ...row, vacationConflicts: byResource[row.id] }))}
      filters={filters}
      view={view}
      tableGroup={tableGroup}
      month={month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7)}
      timelineStart={start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : defaultTimelineStart(today)}
      today={today}
      canEdit={canWrite(user, "manager")}
      readOnly={user.readOnly}
    />
  );
}

async function TrackerAddAction() {
  const user = await getCurrentUser();
  if (!canWrite(user, "manager")) return null;
  return <AddChallengeButton challenges={await listAvailableChallenges()} />;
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
