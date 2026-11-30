import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkflowsManager } from "@/components/settings/workflows-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getCatalogUsage } from "@/server/queries/catalog";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Flujos · Configuración" };

export default function WorkflowsSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [lookups, usage, user] = await Promise.all([getLookups(), getCatalogUsage(), getCurrentUser()]);
  return (
    <WorkflowsManager workflows={lookups.workflows} usage={usage.workflows} canEdit={canWrite(user, "admin")} />
  );
}
