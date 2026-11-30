import { ENTITY_STATE_META } from "@/lib/constants";
import { FolderKanban, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ProgramCards } from "@/components/programs/program-cards";
import { ClientDialog, ProgramDialog } from "@/components/programs/program-dialogs";
import { EmptyState } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getProgramsOverview } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Productos" };

export default function ProgramsPage() {
  return (
    <>
      <PageHeader title="Productos educativos" icon={FolderKanban}>
        <Suspense fallback={null}>
          <HeaderActions />
        </Suspense>
      </PageHeader>
      <PageBody>
        <Suspense fallback={<div className="grid gap-4 p-6">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-64" />)}</div>}>
          <ProgramsContent />
        </Suspense>
      </PageBody>
    </>
  );
}

async function HeaderActions() {
  const [user, lookups] = await Promise.all([getCurrentUser(), getLookups()]);
  if (!canWrite(user, "manager")) return null;
  return (
    <>
      <ClientDialog>
        <Button size="sm" variant="outline">
          <Plus /> Cliente
        </Button>
      </ClientDialog>
      <ProgramDialog clients={lookups.clients}>
        <Button size="sm">
          <Plus /> Programa
        </Button>
      </ProgramDialog>
    </>
  );
}

async function ProgramsContent() {
  const [overview, lookups, user] = await Promise.all([getProgramsOverview(), getLookups(), getCurrentUser()]);
  const canEdit = canWrite(user, "manager");

  if (!overview.clients.length) {
    return <EmptyState icon={FolderKanban} title="Aún no hay clientes" description="Crea un cliente y sus programas para empezar a clasificar la producción." />;
  }

  return (
    <div className="mx-auto grid max-w-[1400px] gap-8 p-6">
      {overview.clients.map(({ client, stats, programs }) => (
        <section
          key={client.id}
          className="rounded-2xl border-2 p-4"
          style={{ backgroundColor: `${client.color}14`, borderColor: `${client.color}50` }}
        >
          <header className="mb-3 flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg text-[11px] font-bold text-white" style={{ backgroundColor: client.color }}>
              {client.code.slice(0, 4)}
            </span>
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                {client.name} ({client.code})
                {canEdit && (
                  <ClientDialog client={client}>
                    <button type="button" aria-label={`Editar ${client.name}`} className="text-muted-foreground hover:text-foreground">
                      <Pencil className="size-3.5" />
                    </button>
                  </ClientDialog>
                )}
              </h2>
              <p className="text-xs text-muted-foreground">
                {ENTITY_STATE_META[client.state].label} · {programs.length} programas · {stats.total} challenges
              </p>
            </div>
            {canEdit && (
              <ProgramDialog clients={lookups.clients} defaultClientId={client.id}>
                <Button size="sm" variant="ghost" className="ml-auto">
                  <Plus /> Programa
                </Button>
              </ProgramDialog>
            )}
          </header>

          {programs.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Sin programas todavía.</p>
          ) : (
            <ProgramCards
              clientId={client.id}
              items={programs}
              clients={lookups.clients}
              canEdit={canEdit}
            />
          )}
        </section>
      ))}
    </div>
  );
}
