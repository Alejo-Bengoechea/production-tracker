import type { Metadata } from "next";
import { Suspense } from "react";
import { TypesManager } from "@/components/settings/catalog-managers";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getCatalogUsage } from "@/server/queries/catalog";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Tipos de challenge · Configuración" };

export default function TypesSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [lookups, usage, user] = await Promise.all([getLookups(), getCatalogUsage(), getCurrentUser()]);
  return <TypesManager types={lookups.types} usage={usage.types} canEdit={canWrite(user, "admin")} />;
}
