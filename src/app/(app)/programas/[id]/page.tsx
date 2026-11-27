import { ChevronRight, FileQuestion, Layers, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { StatTile } from "@/components/charts/charts";
import { NewResourceButton } from "@/components/resources/new-resource-button";
import { StatusIcon, TypeIcon } from "@/components/shared/icons";
import { ColorDot, DueDate, EmptyState, ProgressBar, SectionCard } from "@/components/shared/misc";
import { AvatarStack } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CLOSED_CATEGORIES } from "@/lib/constants";
import { formatDate } from "@/lib/domain/dates";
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
  const [detail, lookups] = await Promise.all([getProgramDetail(id), getLookups()]);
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
  const valid = rows.filter((r) => r.statusCategory !== "canceled");
  const open = valid.filter((r) => !CLOSED_CATEGORIES.includes(r.statusCategory));
  const progress = valid.length ? Math.round(valid.reduce((s, r) => s + r.progress, 0) / valid.length) : 0;
  const owner = lookups.users.find((u) => u.id === program.ownerId);
  const statusById = new Map(lookups.statuses.map((s) => [s.id, s]));
  const typeById = new Map(lookups.types.map((t) => [t.id, t]));
  const groups = [
    ...projects.map((p) => ({ key: p.id, title: `${p.code} · ${p.name}`, dates: p.startDate && p.endDate ? `${formatDate(p.startDate)} – ${formatDate(p.endDate)}` : null, rows: rows.filter((r) => r.projectId === p.id) })),
    { key: "none", title: "Sin proyecto", dates: null, rows: rows.filter((r) => !r.projectId) },
  ].filter((g) => g.rows.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 text-[13px]">
        <Link href="/programas" className="text-muted-foreground hover:text-foreground">
          Programas
        </Link>
        <ChevronRight className="size-3.5 text-muted-foreground" />
        <span className="text-muted-foreground">{client?.name}</span>
        <ChevronRight className="size-3.5 text-muted-foreground" />
        <span className="font-medium">{program.name}</span>
        <div className="ml-auto flex gap-2">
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
              {program.description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{program.description}</p>}
              {owner && <p className="mt-1 text-xs text-muted-foreground">Responsable: {owner.name}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label="Recursos" value={valid.length} hint={`${projects.length} proyectos`} />
            <StatTile label="Activos" value={open.filter((r) => r.statusCategory !== "backlog").length} hint={`${open.filter((r) => r.statusCategory === "backlog").length} en backlog`} />
            <StatTile label="Entregados" value={valid.filter((r) => r.statusCategory === "completed").length} hint={`${progress}% de avance medio`} />
            <StatTile
              label="Retrasados"
              icon={<TriangleAlert className="size-3.5 text-viz-critical" />}
              value={open.filter((r) => r.dueDate && r.dueDate < today).length}
              hint="Deadline vencido"
            />
          </div>

          {groups.map((g) => (
            <SectionCard key={g.key} title={g.title} description={g.dates ?? undefined} bodyClassName="p-0">
              <ul className="grid grid-cols-1 divide-y">
                {g.rows.map((r) => {
                  const status = statusById.get(r.statusId);
                  const type = typeById.get(r.typeId);
                  const closed = CLOSED_CATEGORIES.includes(r.statusCategory);
                  return (
                    <li key={r.id}>
                      <Link href={`/recursos/${r.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-subtle">
                        {status && <StatusIcon category={status.category} color={status.color} />}
                        <span className="w-28 shrink-0 font-mono text-[11px] text-muted-foreground">{r.code}</span>
                        <TypeIcon icon={type?.icon} />
                        <span className="min-w-0 flex-1 truncate text-[13px]">{r.title}</span>
                        <span className="hidden w-32 truncate text-xs text-muted-foreground md:block">{status?.name}</span>
                        <span className="w-24">
                          <ProgressBar value={r.progress} className="h-1" />
                        </span>
                        <AvatarStack users={lookups.roles.map((role) => lookups.users.find((u) => u.id === r.assignments[role.id]))} size="xs" />
                        <DueDate date={r.dueDate} today={today} closed={closed} className="w-16 text-right text-xs" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </SectionCard>
          ))}
          {groups.length === 0 && (
            <EmptyState icon={Layers} title="Este programa aún no tiene recursos">
              <NewResourceButton defaults={{ programId: program.id }} variant="outline" />
            </EmptyState>
          )}
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ColorDot color={program.color} /> Los códigos de los recursos siguen la plantilla definida en Configuración.
          </p>
        </div>
      </div>
    </div>
  );
}
