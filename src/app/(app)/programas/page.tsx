import { FolderKanban, Pencil, Plus, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ClientDialog, ProgramDialog, ProjectDialog } from "@/components/programs/program-dialogs";
import { ColorDot, EmptyState, ProgressBar } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ENTITY_STATE_META } from "@/lib/constants";
import { formatDate } from "@/lib/domain/dates";
import { getCurrentUser, hasAccess } from "@/server/auth";
import { getProgramsOverview } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Programas" };

export default function ProgramsPage() {
  return (
    <>
      <PageHeader title="Programas educativos" icon={FolderKanban}>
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
  if (!hasAccess(user, "editor")) return null;
  const users = lookups.users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name }));
  return (
    <>
      <ClientDialog>
        <Button size="sm" variant="outline">
          <Plus /> Cliente
        </Button>
      </ClientDialog>
      <ProgramDialog clients={lookups.clients} users={users}>
        <Button size="sm">
          <Plus /> Programa
        </Button>
      </ProgramDialog>
    </>
  );
}

async function ProgramsContent() {
  const [overview, lookups, user] = await Promise.all([getProgramsOverview(), getLookups(), getCurrentUser()]);
  const canEdit = hasAccess(user, "editor");
  const users = lookups.users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name }));

  if (!overview.clients.length) {
    return <EmptyState icon={FolderKanban} title="Aún no hay clientes" description="Crea un cliente y sus programas para empezar a clasificar la producción." />;
  }

  return (
    <div className="mx-auto grid max-w-[1400px] gap-8 p-6">
      {overview.clients.map(({ client, stats, programs }) => (
        <section key={client.id}>
          <header className="mb-3 flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg text-[11px] font-bold text-white" style={{ backgroundColor: client.color }}>
              {client.code.slice(0, 4)}
            </span>
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                {client.name}
                {canEdit && (
                  <ClientDialog client={client}>
                    <button type="button" aria-label={`Editar ${client.name}`} className="text-muted-foreground hover:text-foreground">
                      <Pencil className="size-3.5" />
                    </button>
                  </ClientDialog>
                )}
              </h2>
              <p className="text-xs text-muted-foreground">
                {client.contact ? `${client.contact} · ` : ""}
                {programs.length} programas · {stats.total} recursos · {stats.delivered} entregados
              </p>
            </div>
            {canEdit && (
              <ProgramDialog clients={lookups.clients} users={users} defaultClientId={client.id}>
                <Button size="sm" variant="ghost" className="ml-auto">
                  <Plus /> Programa
                </Button>
              </ProgramDialog>
            )}
          </header>

          {programs.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Sin programas todavía.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {programs.map(({ program, stats: ps, projects }) => (
                <article key={program.id} className="flex flex-col rounded-xl border bg-card">
                  <div className="flex items-start gap-3 px-4 pt-4">
                    <span className="mt-1 h-8 w-1 rounded-full" style={{ backgroundColor: program.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">{program.code}</span>
                        <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">
                          <ColorDot color={ENTITY_STATE_META[program.state].color} className="size-1.5" />
                          {ENTITY_STATE_META[program.state].label}
                        </span>
                      </div>
                      <Link href={`/programas/${program.id}`} className="block truncate text-[15px] font-semibold hover:underline">
                        {program.name}
                      </Link>
                      {program.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{program.description}</p>}
                    </div>
                    {canEdit && (
                      <ProgramDialog program={program} clients={lookups.clients} users={users}>
                        <Button size="icon-xs" variant="ghost" aria-label={`Editar ${program.name}`}>
                          <Pencil />
                        </Button>
                      </ProgramDialog>
                    )}
                  </div>
                  <div className="grid gap-1.5 px-4 py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Progreso</span>
                      <span className="tabular">{ps.progress}%</span>
                    </div>
                    <ProgressBar value={ps.progress} />
                    <div className="flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
                      <span className="tabular">{ps.total} recursos</span>
                      <span className="tabular">{ps.active} activos</span>
                      <span className="tabular">{ps.delivered} entregados</span>
                      {ps.overdue > 0 && (
                        <span className="inline-flex items-center gap-1 text-foreground">
                          <TriangleAlert className="size-3 text-viz-critical" /> {ps.overdue} retrasados
                        </span>
                      )}
                      {ps.nextDue && <span>Próximo deadline {formatDate(ps.nextDue)}</span>}
                    </div>
                  </div>
                  <div className="mt-auto border-t px-2 py-2">
                    <p className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Proyectos</p>
                    {projects.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Sin proyectos</p>}
                    {projects.map(({ project, stats: pjs }) => (
                      <div key={project.id} className="group flex items-center gap-2 rounded-md px-2 py-1 hover:bg-subtle">
                        <span className="font-mono text-[11px] text-muted-foreground">{project.code}</span>
                        <Link href={`/recursos?programa=${program.id}&proyecto=${project.id}`} className="min-w-0 flex-1 truncate text-[13px] hover:underline">
                          {project.name}
                        </Link>
                        <span className="text-[11px] text-muted-foreground tabular">
                          {pjs.delivered}/{pjs.total}
                        </span>
                        <span className="w-12">
                          <ProgressBar value={pjs.progress} className="h-1" />
                        </span>
                        {canEdit && (
                          <ProjectDialog project={project} programId={program.id} programLabel={`${program.code} · ${program.name}`}>
                            <button type="button" aria-label={`Editar ${project.name}`} className="invisible text-muted-foreground hover:text-foreground group-hover:visible">
                              <Pencil className="size-3" />
                            </button>
                          </ProjectDialog>
                        )}
                      </div>
                    ))}
                    {canEdit && (
                      <ProjectDialog programId={program.id} programLabel={`${program.code} · ${program.name}`}>
                        <button type="button" className="mt-1 flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-subtle hover:text-foreground">
                          <Plus className="size-3" /> Añadir proyecto
                        </button>
                      </ProjectDialog>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
