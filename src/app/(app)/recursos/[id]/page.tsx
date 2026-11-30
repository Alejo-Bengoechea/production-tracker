import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/shared/misc";
import { ResourceDetailView } from "@/components/resources/detail/resource-detail";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";
import { getResourceDetail, listResourceOptions } from "@/server/queries/resources";
import { requestToday } from "@/server/request";

export default function ResourcePage(props: PageProps<"/recursos/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Detail params={props.params} />
    </Suspense>
  );
}

async function Detail({ params }: Pick<PageProps<"/recursos/[id]">, "params">) {
  const { id } = await params;
  const [detail, lookups, options, user, today] = await Promise.all([
    getResourceDetail(id),
    getLookups(),
    listResourceOptions(),
    getCurrentUser(),
    requestToday(),
  ]);

  if (!detail) {
    return (
      <EmptyState icon={FileQuestion} title="Challenge no encontrado" description="Puede que se haya eliminado o que el enlace no sea correcto.">
        <Button asChild variant="outline" size="sm">
          <Link href="/recursos">Volver a challenges</Link>
        </Button>
      </EmptyState>
    );
  }

  return (
    <ResourceDetailView
      detail={detail}
      lookups={lookups}
      options={options}
      today={today}
      canEdit={canWrite(user, "manager")}
      canComment={canWrite(user, "member")}
      currentUser={{ id: user.id, name: user.name, color: user.color, isAdmin: canWrite(user, "admin") }}
    />
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex h-12 items-center border-b px-4">
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex flex-1">
        <div className="mx-auto w-full max-w-3xl space-y-4 px-8 py-8">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-20 w-full" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
        <div className="w-80 space-y-3 border-l p-4">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="h-7 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
