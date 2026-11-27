import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientsManager, TypesManager } from "@/components/settings/catalog-managers";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, hasAccess } from "@/server/auth";
import { getCatalogUsage } from "@/server/queries/catalog";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Tipos y clientes · Configuración" };

export default function CatalogSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [lookups, usage, user] = await Promise.all([getLookups(), getCatalogUsage(), getCurrentUser()]);
  return (
    <div className="grid gap-10">
      <TypesManager types={lookups.types} workflows={lookups.workflows} usage={usage.types} canEdit={user.access === "admin"} />
      <ClientsManager clients={lookups.clients} usage={usage.clients} canEdit={hasAccess(user, "editor")} />
    </div>
  );
}
