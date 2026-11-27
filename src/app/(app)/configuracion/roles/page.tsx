import type { Metadata } from "next";
import { Suspense } from "react";
import { RolesManager } from "@/components/settings/catalog-managers";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/server/auth";
import { getCatalogUsage } from "@/server/queries/catalog";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Roles · Configuración" };

export default function RolesSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [lookups, usage, user] = await Promise.all([getLookups(), getCatalogUsage(), getCurrentUser()]);
  return <RolesManager roles={lookups.roles} usage={usage.roles} canEdit={user.access === "admin"} />;
}
