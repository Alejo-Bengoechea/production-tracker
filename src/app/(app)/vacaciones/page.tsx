import { Palmtree } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { VacationPlanner } from "@/components/vacations/vacation-planner";
import { canWrite, getCurrentUser } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";
import { getVacationOverview } from "@/server/queries/vacations";
import { requestToday } from "@/server/request";

export const metadata: Metadata = { title: "Vacaciones" };
const collator = new Intl.Collator("es", { sensitivity: "base" });

function compareParticipants(a: { name: string; role?: string }, b: { name: string; role?: string }) {
  return Number(!a.role) - Number(!b.role) || collator.compare(a.role ?? "", b.role ?? "") || collator.compare(a.name, b.name);
}

export default function VacationsPage() {
  return (
    <>
      <PageHeader title="Vacaciones" icon={Palmtree} />
      <Suspense fallback={<Skeleton className="m-4 h-64" />}><Content /></Suspense>
    </>
  );
}

async function Content() {
  const user = await getCurrentUser();
  const [{ entries }, today, lookups] = await Promise.all([getVacationOverview(), requestToday(), getLookups()]);
  const canManagePeople = canWrite(user, "manager");
  const userRoles = new Map(lookups.userRoles.map(({ id, name }) => [id, name]));
  const personRoles = new Map(lookups.personRoles.map(({ id, name }) => [id, name]));
  const collaborators = lookups.people.filter(({ category }) => category !== "client");
  const collaboratorIds = new Set(collaborators.map(({ id }) => id));
  return <VacationPlanner entries={entries.filter(({ personId }) => !personId || collaboratorIds.has(personId))}
    today={today} canRequest={!user.readOnly} userId={user.id}
    canManagePeople={canManagePeople} canReview={canWrite(user, "admin")}
    users={lookups.users.filter(({ kind }) => kind === "account")
      .map(({ id, name, userRoleId }) => ({ id, name, role: userRoles.get(userRoleId ?? "") })).sort(compareParticipants)}
    people={collaborators
      .map(({ id, name, active, personRoleId }) => ({ id, name, active, role: personRoles.get(personRoleId ?? "") })).sort(compareParticipants)} />;
}
