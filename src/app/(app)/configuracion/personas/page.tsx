import type { Metadata } from "next";
import { Suspense } from "react";
import { PeopleManager } from "@/components/settings/people-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getCatalogUsage } from "@/server/queries/catalog";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Personas asignables · Configuración" };

export default function PeopleSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [lookups, usage, user] = await Promise.all([getLookups(), getCatalogUsage(), getCurrentUser()]);
  return <PeopleManager people={lookups.people} roles={lookups.personRoles} usage={usage.people} canEdit={canWrite(user, "admin")} />;
}
