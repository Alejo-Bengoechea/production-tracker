import type { Metadata } from "next";
import { Suspense } from "react";
import { UsersManager } from "@/components/settings/users-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getTeamWorkload } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Usuarios · Configuración" };

export default function UsersSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [lookups, user, team] = await Promise.all([getLookups(), getCurrentUser(), getTeamWorkload()]);
  const stats = Object.fromEntries(team.members.map((m) => [m.user.id, { open: m.resourceCount }]));
  return <UsersManager users={lookups.users} roles={lookups.userRoles} canEdit={canWrite(user, "admin")} actorAccess={user.access} stats={stats} />;
}
