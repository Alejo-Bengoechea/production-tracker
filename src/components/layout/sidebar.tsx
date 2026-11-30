import { CalendarDays } from "lucide-react";
import { getISOWeek } from "date-fns";
import Image from "next/image";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { APP_NAME } from "@/lib/constants";
import { formatDate, fromISODate } from "@/lib/domain/dates";
import { getCurrentUser } from "@/server/auth";
import { getMyWork } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";
import { listSavedViews } from "@/server/queries/views";
import { requestToday } from "@/server/request";
import { getSettings } from "@/server/services/settings";
import { NavLinks, SavedViewsNav, SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";
import { UserPreviewSelector } from "./user-preview";
import { ACCESS_META } from "@/lib/constants";
import { SidebarShell } from "./sidebar-shell";

export function Sidebar() {
  return (
    <SidebarShell heading={
      <Image src="/netex-logo.png" alt="Netex" width={1280} height={472} loading="eager"
        className="ml-2 h-11 w-auto shrink-0 object-contain dark:invert" />
    }>
      <div className="border-b p-2">
        <Suspense fallback={<Skeleton className="h-10 w-full" />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
      <Suspense fallback={<NavLinks pathname={null} />}>
        <NavWithCounts />
      </Suspense>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-2">
        <Suspense fallback={null}>
          <SavedViews />
        </Suspense>
      </div>

      <Suspense fallback={<div className="h-12 shrink-0 border-t" />}>
        <TodaySummary />
      </Suspense>

      <div className="flex min-w-0 items-center gap-2 border-t px-4 py-3">
        <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">L</div>
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-semibold text-foreground">{APP_NAME}</p>
          <Suspense fallback={<p className="text-[11px] text-muted-foreground">Producción formativa</p>}>
            <OrgName />
          </Suspense>
        </div>
      </div>
    </SidebarShell>
  );
}

async function TodaySummary() {
  const today = await requestToday();
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-t px-4 py-2.5 text-xs">
      <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 leading-tight">
        <p className="truncate capitalize text-foreground">{formatDate(today, "EEEE d 'de' MMMM")}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Semana {getISOWeek(fromISODate(today))} del año</p>
      </div>
    </div>
  );
}

async function OrgName() {
  const settings = await getSettings();
  return <p className="truncate text-[11px] text-muted-foreground">{settings.orgName}</p>;
}

async function NavWithCounts() {
  const user = await getCurrentUser();
  const myWork = await getMyWork(user.id);
  return (
    <SidebarNav
      counts={{
        "/mi-trabajo": myWork.active.length,
      }}
    />
  );
}

async function SavedViews() {
  const user = await getCurrentUser();
  const views = await listSavedViews(user.id);
  return <SavedViewsNav readOnly={user.readOnly} views={views.map((v) => ({ id: v.id, name: v.name, query: v.query }))} />;
}

async function CurrentUserMenu() {
  const [user, lookups] = await Promise.all([getCurrentUser(), getLookups()]);
  const role = lookups.userRoles.find((r) => r.id === user.userRoleId);
  const canSwitch = user.access === "superadmin" && !user.readOnly && !user.dummySession;
  return (
    <>
      <UserMenu
        readOnly={user.readOnly}
        dummySession={user.dummySession}
        dummyAccounts={canSwitch ? lookups.users
          .filter((account) => account.isDummy && account.kind === "account" && account.active && account.email && account.access !== "superadmin")
          .map(({ id, name }) => ({ id, name })) : []}
        user={{ id: user.id, name: user.name, color: user.color, access: user.access, photoVersion: user.photoVersion, roleName: role?.name ?? null }}
      />
      {canSwitch && (
        <UserPreviewSelector accounts={lookups.users
          .filter((account) => account.kind === "account" && account.active && account.email && !account.isDummy)
          .map((account) => ({ value: account.id, label: `${account.name} · ${ACCESS_META[account.access].label}` }))} />
      )}
    </>
  );
}
