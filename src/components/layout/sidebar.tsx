import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { APP_NAME } from "@/lib/constants";
import { getCurrentUser } from "@/server/auth";
import { getAlerts, getMyWork } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";
import { listSavedViews } from "@/server/queries/views";
import { getSettings } from "@/server/services/settings";
import { NavLinks, SavedViewsNav, SidebarActions, SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

export function Sidebar() {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="flex h-12 items-center gap-2 px-4">
        <div className="flex size-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
          L
        </div>
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-semibold text-foreground">{APP_NAME}</p>
          <Suspense fallback={<p className="text-[11px] text-muted-foreground">Producción formativa</p>}>
            <OrgName />
          </Suspense>
        </div>
      </div>

      <SidebarActions />

      <Suspense fallback={<NavLinks pathname={null} />}>
        <NavWithCounts />
      </Suspense>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-2">
        <Suspense fallback={null}>
          <SavedViews />
        </Suspense>
      </div>

      <div className="border-t p-2">
        <Suspense fallback={<Skeleton className="h-10 w-full" />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
    </aside>
  );
}

async function OrgName() {
  const settings = await getSettings();
  return <p className="truncate text-[11px] text-muted-foreground">{settings.orgName}</p>;
}

async function NavWithCounts() {
  const user = await getCurrentUser();
  const [alerts, myWork] = await Promise.all([getAlerts(), getMyWork(user.id)]);
  return (
    <SidebarNav
      counts={{
        "/alertas": alerts.filter((a) => a.severity !== "low").length,
        "/mi-trabajo": myWork.inProgress.length,
      }}
    />
  );
}

async function SavedViews() {
  const user = await getCurrentUser();
  const views = await listSavedViews(user.id);
  return <SavedViewsNav views={views.map((v) => ({ id: v.id, name: v.name, query: v.query }))} />;
}

async function CurrentUserMenu() {
  const [user, lookups] = await Promise.all([getCurrentUser(), getLookups()]);
  const role = lookups.roles.find((r) => r.id === user.roleId);
  return (
    <UserMenu
      user={{ id: user.id, name: user.name, color: user.color, access: user.access, roleName: role?.name ?? null }}
      users={lookups.users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, color: u.color, access: u.access }))}
    />
  );
}
