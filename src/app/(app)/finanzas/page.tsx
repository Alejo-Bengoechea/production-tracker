import { asc, desc, eq } from "drizzle-orm";
import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cn } from "cn";
import { FinanceTable, type FinanceRow } from "@/components/finance/finance-table";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ColorDot } from "@/components/shared/misc";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { clients, financeOffers, financeServices, people, personRoles, programs, resources, workspaceProjects } from "@/db/schema";
import { firstParam } from "@/lib/filters";
import { isClientServiceRole } from "@/lib/finance";
import { getCurrentUser, canWrite } from "@/server/auth";

export const metadata: Metadata = { title: "Finanzas" };

export default function FinancePage({ searchParams }: PageProps<"/finanzas">) {
  return (
    <>
      <PageHeader title="Finanzas" icon={Wallet} />
      <PageBody>
        <Suspense fallback={<Skeleton className="m-6 h-64" />}>
          <FinanceContent searchParams={searchParams} />
        </Suspense>
      </PageBody>
    </>
  );
}

async function FinanceContent({ searchParams }: Pick<PageProps<"/finanzas">, "searchParams">) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const offersTab = firstParam(params.vista) === "ofertas";
  const canEdit = canWrite(user, "manager");
  const clientList = await db.select().from(clients).orderBy(asc(clients.name), asc(clients.code));
  const client = clientList.find((item) => item.id === firstParam(params.cliente));
  const clientHref = (id: string) => `/finanzas?cliente=${encodeURIComponent(id)}`;

  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-4 sm:p-6">
      <nav aria-label="Finanzas" className="flex w-fit gap-1 rounded-lg bg-muted p-1 text-sm">
        <FinanceLink href="/finanzas" active={!offersTab}>Servicios</FinanceLink>
        <FinanceLink href="/finanzas?vista=ofertas" active={offersTab}>Ofertas</FinanceLink>
      </nav>
      {!offersTab && clientList.length > 0 && (
        <nav aria-label="Clientes de Servicios" className="flex flex-wrap gap-1 border-b pb-2 text-sm">
          <FinanceLink href="/finanzas" active={!client}>Todos los clientes</FinanceLink>
          {clientList.map((item) => (
            <FinanceLink key={item.id} href={clientHref(item.id)} active={item.id === client?.id}>
              <ColorDot color={item.color} /> {item.name} ({item.code})
            </FinanceLink>
          ))}
        </nav>
      )}
      {offersTab ? <Offers canEdit={canEdit} clientList={clientList} /> : clientList.length
        ? <Services key={client?.id ?? "all-clients"} clientId={client?.id ?? null} canEdit={canEdit} clientList={clientList} />
        : <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Aún no hay clientes para registrar servicios.</p>}
    </div>
  );
}

function FinanceLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} scroll={false}
      className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium",
        active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:bg-subtle hover:text-foreground")}>
      {children}
    </Link>
  );
}

async function Services({ clientId, canEdit, clientList }: { clientId: string | null; canEdit: boolean; clientList: { id: string; name: string; code: string }[] }) {
  const [services, peopleList, roles, challenges] = await Promise.all([
    db.select().from(financeServices).where(clientId ? eq(financeServices.clientId, clientId) : undefined).orderBy(desc(financeServices.createdAt)),
    db.select({ id: people.id, name: people.name, active: people.active, personRoleId: people.personRoleId }).from(people).orderBy(asc(people.name)),
    db.select().from(personRoles).orderBy(asc(personRoles.name)),
    listFinanceChallenges(),
  ]);
  const roleNames = new Map(roles.map(({ id, name }) => [id, name]));
  const rows: FinanceRow[] = services.map(({ id, clientId, service, collaboratorId, workspace, product, challengeId, assigned, charged, size }) => ({
    id, values: { clientId, service, serviceName: roleNames.get(service) ?? "", collaboratorId: collaboratorId ?? "", workspace, product, challengeId: challengeId ?? "", assigned: assigned ?? "", charged: charged ?? "", size: size ?? "" },
  }));
  return <FinanceTable target={{ kind: "service", clientId }} rows={rows} canEdit={canEdit} collaborators={peopleList} challenges={challenges}
    roles={roles.filter(({ name }) => !isClientServiceRole(name)).map(({ id, name }) => ({ value: id, label: name }))}
    clients={clientList.map(({ id, code }) => ({ value: id, label: code }))} />;
}

async function Offers({ canEdit, clientList }: { canEdit: boolean; clientList: { code: string; name: string }[] }) {
  const [offers, projects, challenges] = await Promise.all([
    db.select().from(financeOffers).orderBy(desc(financeOffers.createdAt)),
    db.select().from(workspaceProjects).orderBy(asc(workspaceProjects.code)),
    listFinanceChallenges(),
  ]);
  const rows: FinanceRow[] = offers.map(({ id, identifier, product, challengeId, priceCents, currency, workspaceId, status, comments }) => ({
    id, values: { identifier, product, challengeId: challengeId ?? "", price: (priceCents / 100).toFixed(2), currency, workspaceId: workspaceId ?? "", status, comments: comments ?? "" },
  }));
  return <FinanceTable target={{ kind: "offer" }} rows={rows} canEdit={canEdit} workspaceCodes={projects.map(({ code }) => code)}
    challenges={challenges} clients={clientList.map(({ code }) => ({ value: code.toUpperCase(), label: code }))} />;
}

function listFinanceChallenges() {
  return db.select({
    id: resources.id, name: resources.title, code: resources.code,
    clientId: clients.id, clientCode: clients.code, programId: programs.id, programName: programs.name, programCode: programs.code,
  }).from(resources).innerJoin(programs, eq(resources.programId, programs.id))
    .innerJoin(clients, eq(programs.clientId, clients.id)).orderBy(asc(resources.title), asc(resources.code));
}
