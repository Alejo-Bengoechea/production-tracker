import { ChevronRight, FileQuestion, Layers, Pencil, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { StatTile } from "@/components/charts/charts";
import { ProjectDialog } from "@/components/programs/program-dialogs";
import { ProgramChallenges, type ChallengeGroup } from "@/components/programs/program-challenges";
import { NewResourceButton } from "@/components/resources/new-resource-button";
import { TypeIcon } from "@/components/shared/icons";
import { ColorDot, DueDate, EmptyState } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/domain/dates";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getProgramDetail } from "@/server/queries/insights";
import { getLookups } from "@/server/queries/lookups";

export default function ProgramPage(props: PageProps<"/programas/[id]">) {
  return (
    <Suspense fallback={<div className="grid gap-4 p-6"><Skeleton className="h-10 w-80" /><Skeleton className="h-24" /><Skeleton className="h-96" /></div>}>
      <ProgramContent params={props.params} />
    </Suspense>
  );
}

async function ProgramContent({ params }: Pick<PageProps<"/programas/[id]">, "params">) {
  const { id } = await params;
  const [detail, lookups, user] = await Promise.all([getProgramDetail(id), getLookups(), getCurrentUser()]);
  if (!detail) {
    return (
      <EmptyState icon={FileQuestion} title="Programa no encontrado">
        <Button asChild size="sm" variant="outline">
          <Link href="/programas">Volver a programas</Link>
        </Button>
      </EmptyState>
    );
  }
  const { program, client, projects, rows, today } = detail;
  const canEdit = canWrite(user, "manager");
  const valid = rows;
  const open = valid.filter((r) => r.state !== "archived");
  const typeById = new Map(lookups.types.map((t) => [t.id, t]));
  const itemsByJourney = new Map<string | null, ChallengeGroup["items"]>();
  for (const row of rows) {
    const type = typeById.get(row.typeId);
    const items = itemsByJourney.get(row.projectId) ?? [];
    items.push({
      id: row.id,
      label: `${row.code} ${row.title}`,
      title: row.title,
      card: (
        <Link href={`/recursos/${row.id}`} draggable={false} className="flex h-full min-w-0 flex-col gap-2 rounded-md px-3 pb-3 pt-1 hover:bg-subtle">
          <span className="truncate font-mono text-[10px] font-medium text-muted-foreground" title={row.code}>{row.code}</span>
          <span className="line-clamp-2 text-sm font-semibold leading-snug" title={row.title}>{row.title}</span>
          <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1"><TypeIcon icon={type?.icon} /><span className="truncate">{type?.name}</span></span>
            {row.dueDate && <DueDate date={row.dueDate} today={today} closed={row.state === "archived"} className="text-[11px]" />}
          </div>
        </Link>
      ),
      content: (
        <Link href={`/recursos/${row.id}`} draggable={false} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-2.5 hover:bg-subtle">
          <span className="max-w-[42%] shrink-0 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground" title={row.code}>{row.code}</span>
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium" title={row.title}>{row.title}</span>
          <span className="hidden shrink-0 text-muted-foreground @min-[26rem]:inline-flex"><TypeIcon icon={type?.icon} /></span>
          {row.dueDate && <DueDate date={row.dueDate} today={today} closed={row.state === "archived"} className="hidden shrink-0 text-right text-xs @min-[26rem]:inline" />}
        </Link>
      ),
    });
    itemsByJourney.set(row.projectId, items);
  }
  const groups: ChallengeGroup[] = [
    { projectId: null, title: "Challenges sin asignar", items: itemsByJourney.get(null) ?? [] },
    ...projects.map((project) => ({
      projectId: project.id,
      title: `${project.code} · ${project.name}`,
      description: project.startDate && project.endDate
        ? `${formatDate(project.startDate)} – ${formatDate(project.endDate)}`
        : undefined,
      items: itemsByJourney.get(project.id) ?? [],
      action: canEdit ? (
        <ProjectDialog project={project} challengeCount={itemsByJourney.get(project.id)?.length ?? 0} programId={program.id} programLabel={`${program.code} · ${program.name}`}>
          <Button size="sm" variant="ghost"><Pencil /> Editar journey</Button>
        </ProjectDialog>
      ) : undefined,
    })),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 text-[13px]">
        <Link href="/programas" className="text-muted-foreground hover:text-foreground">
          Programas
        </Link>
        <ChevronRight className="size-3.5 text-muted-foreground" />
        <span className="text-muted-foreground">{client && `${client.name} (${client.code})`}</span>
        <ChevronRight className="size-3.5 text-muted-foreground" />
        <span className="font-medium">{program.name}</span>
        <div className="ml-auto flex gap-2">
          {canEdit && (
            <ProjectDialog programId={program.id} programLabel={`${program.code} · ${program.name}`}>
              <Button size="sm" variant="outline">
                <Plus /> Agregar journey
              </Button>
            </ProjectDialog>
          )}
          <Button size="sm" variant="outline" asChild>
            <Link href={`/recursos?programa=${program.id}`}>
              <Layers /> Abrir en el tracker
            </Link>
          </Button>
          <NewResourceButton defaults={{ programId: program.id }} />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        <div className="mx-auto grid max-w-[1200px] gap-4 p-6">
          <div className="flex items-start gap-3">
            <span className="mt-1 h-10 w-1.5 rounded-full" style={{ backgroundColor: program.color }} />
            <div>
              <p className="font-mono text-xs text-muted-foreground">
                {client?.code} / {program.code}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">{program.name}</h1>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatTile label="Challenges" value={valid.length} hint={`${projects.length} journeys`} />
            <StatTile label="Activos" value={open.filter((r) => r.state === "active").length} hint={`${open.filter((r) => r.state === "inactive").length} inactivos`} />
            <StatTile
              label="Retrasados"
              icon={<TriangleAlert className="size-3.5 text-viz-critical" />}
              value={open.filter((r) => r.dueDate && r.dueDate < today).length}
              hint="Deadline vencido"
            />
          </div>

          <ProgramChallenges
            programId={program.id}
            groups={groups}
            canEdit={canEdit}
            programs={canEdit ? lookups.programs.filter((candidate) => candidate.id !== program.id).map((candidate) => ({
              value: candidate.id,
              label: `${candidate.name} (${candidate.code})`,
              group: lookups.clients.find((owner) => owner.id === candidate.clientId)?.name,
            })) : []}
          />
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ColorDot color={program.color} /> Los códigos de los recursos siguen la plantilla definida en Configuración.
          </p>
        </div>
      </div>
    </div>
  );
}
