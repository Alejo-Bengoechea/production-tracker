import type { Metadata } from "next";
import { Suspense } from "react";
import { RolesManager } from "@/components/settings/catalog-managers";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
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
  const [lookups, user] = await Promise.all([getLookups(), getCurrentUser()]);
  const usage: Record<string, number> = {};
  for (const id of [...lookups.users.map((account) => account.userRoleId), ...lookups.people.map((person) => person.personRoleId)]) {
    if (id) usage[id] = (usage[id] ?? 0) + 1;
  }
  return <RolesManager userRoles={lookups.userRoles} personRoles={lookups.personRoles} usage={usage} canEdit={canWrite(user, "admin")} />;
}
