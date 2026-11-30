"use client";

import { FolderInput, GripVertical, LayoutGrid, List, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition, type DragEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { SectionCard } from "@/components/shared/misc";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { FormSelect } from "@/components/shared/form-controls";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { moveProgramChallengeAction } from "@/server/actions/programs";
import { deleteResourcesAction, updateResourceAction } from "@/server/actions/resources";

export type ChallengeGroup = {
  projectId: string | null;
  title: string;
  description?: string;
  action?: ReactNode;
  items: { id: string; label: string; title: string; content: ReactNode; card: ReactNode }[];
};

type Move = Omit<Parameters<typeof moveProgramChallengeAction>[0], "programId">;
type Assignment = { kind: "journey" | "program"; ids: string[] };
const UNASSIGNED = "unassigned";

function moveChallenge(groups: ChallengeGroup[], { resourceIds, projectId, beforeId }: Move) {
  const ids = new Set(resourceIds);
  const moving = groups.flatMap((group) => group.items).filter(({ id }) => ids.has(id));
  const destination = groups.find((group) => group.projectId === projectId);
  if (!moving.length || !destination || (beforeId !== null &&
    (ids.has(beforeId) || !destination.items.some(({ id }) => id === beforeId)))) return groups;
  return groups.map((group) => {
    const items = group.items.filter(({ id }) => !ids.has(id));
    if (group.projectId === projectId) {
      const index = beforeId === null ? items.length : items.findIndex(({ id }) => id === beforeId);
      items.splice(index, 0, ...moving);
    }
    return items.length === group.items.length && items.every((row, index) => row === group.items[index])
      ? group
      : { ...group, items };
  });
}

export function ProgramChallenges({
  programId,
  groups,
  canEdit,
  programs,
}: {
  programId: string;
  groups: ChallengeGroup[];
  canEdit: boolean;
  programs: { value: string; label: string; group?: string }[];
}) {
  const [ordered, applyMove] = useOptimistic(groups, moveChallenge);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [gridJourneys, setGridJourneys] = useState<Set<string>>(() => new Set());
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [target, setTarget] = useState<{ projectId: string | null; beforeId: string | null } | null>(null);
  const [pending, startTransition] = useTransition();
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const confirmDelete = useDeleteConfirmation();
  const selection = ordered.flatMap(({ items }) => items.filter((item) => selected.has(item.id)).map((item) => item.id));

  function openAssignment(kind: Assignment["kind"], ids: string[]) {
    setDestination(null);
    setAssignment({ kind, ids });
  }

  function clearMoved(ids: string[]) {
    setSelected((previous) => new Set([...previous].filter((id) => !ids.includes(id))));
  }

  function confirmAssignment() {
    if (!assignment || destination === null || pending) return;
    const { kind, ids } = assignment;
    const move = {
      resourceIds: ids,
      projectId: kind === "journey" && destination !== UNASSIGNED ? destination : null,
      beforeId: null,
      destinationProgramId: kind === "program" ? destination : undefined,
    };
    startTransition(async () => {
      if (kind === "journey") applyMove(move);
      const result = await moveProgramChallengeAction({ programId, ...move });
      if (!result.ok) return void toast.error(result.error);
      clearMoved(ids);
      setAssignment(null);
      toast.success(ids.length === 1 ? "Challenge reasignado" : `${ids.length} Challenges reasignados`);
    });
  }

  function confirmRemoval(id: string, label: string) {
    confirmDelete(`¿Eliminar «${label}»?`, () => {
      startTransition(async () => {
        const result = await deleteResourcesAction([id]);
        if (!result.ok) return void toast.error(result.error);
        clearMoved([id]);
        toast.success("Challenge eliminado");
      });
    }, "Se eliminará el Challenge del catálogo y de Producción.");
  }

  function dragOver(event: DragEvent, projectId: string | null, beforeId: string | null) {
    if (!draggedIds.length || pending) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    setTarget((current) => current?.projectId === projectId && current.beforeId === beforeId
      ? current
      : { projectId, beforeId });
  }

  function drop(event: DragEvent, projectId: string | null, beforeId: string | null) {
    if (!draggedIds.length || pending) return;
    event.preventDefault();
    event.stopPropagation();
    setDraggedIds([]);
    setTarget(null);
    const move = { resourceIds: draggedIds, projectId, beforeId };
    if (moveChallenge(ordered, move).every((group, index) => group === ordered[index])) return;
    startTransition(async () => {
      applyMove(move);
      const result = await moveProgramChallengeAction({ programId, ...move });
      if (!result.ok) toast.error(result.error);
      else clearMoved(move.resourceIds);
    });
  }

  function select(ids: string[], checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function renderGroup(group: ChallengeGroup) {
    const { projectId, title, description, action, items } = group;
    const active = target?.projectId === projectId;
    const grid = projectId !== null && gridJourneys.has(projectId);
    const count = items.filter(({ id }) => selected.has(id)).length;
    function position(event: DragEvent, index: number) {
      const rect = event.currentTarget.getBoundingClientRect();
      const before = grid ? event.clientX < rect.left + rect.width / 2 : event.clientY < rect.top + rect.height / 2;
      const start = before ? index : index + 1;
      return items.slice(start).find(({ id }) => !draggedIds.includes(id))?.id ?? null;
    }
    return (
      <div
        key={projectId ?? "unassigned"}
        className={cn("@container min-w-0 rounded-xl", active && "ring-2 ring-primary/30")}
        onDragOver={(event) => dragOver(event, projectId, null)}
        onDrop={(event) => drop(event, projectId, null)}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null);
        }}
      >
        <SectionCard title={title} description={description} action={projectId === null ? action : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div role="group" aria-label={`Visualización de ${title}`} className="flex gap-0.5 rounded-lg border p-0.5">
              {[{ label: "Lista", icon: List, grid: false }, { label: "Cuadrícula", icon: LayoutGrid, grid: true }].map((view) => (
                <Button key={view.label} type="button" size="icon-xs" variant={grid === view.grid ? "secondary" : "ghost"}
                  aria-label={view.label} aria-pressed={grid === view.grid} title={view.label}
                  onClick={() => {
                    if (view.grid) clearMoved(items.map(({ id }) => id));
                    setGridJourneys((previous) => {
                      const next = new Set(previous);
                      if (view.grid) next.add(projectId);
                      else next.delete(projectId);
                      return next;
                    });
                  }}>
                  <view.icon />
                </Button>
              ))}
            </div>
            {action}
          </div>
        )} bodyClassName="p-0">
          {canEdit && !grid && items.length > 0 && (
            <label className="flex items-center gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
              <Checkbox
                aria-label={`Seleccionar todos en ${title}`}
                checked={count === items.length ? true : count > 0 ? "indeterminate" : false}
                disabled={pending}
                onCheckedChange={(checked) => select(items.map(({ id }) => id), checked === true)}
              />
              Seleccionar todos {count > 0 && `(${count}/${items.length})`}
            </label>
          )}
          {items.length === 0 && (
            <p className="px-4 py-3 text-xs text-muted-foreground">
              {projectId ? "Sin challenges en este journey." : "No hay challenges sin asignar."}
            </p>
          )}
          <ul className={cn("grid", grid
            ? "gap-3 p-3 @min-[17rem]:grid-cols-2 @min-[27rem]:grid-cols-3 @min-[37rem]:grid-cols-4 @min-[47rem]:grid-cols-5"
            : "divide-y")}>
            {items.map(({ id, label, title, content, card }, index) => (
              <li
                key={id}
                draggable={canEdit && !pending && !grid}
                onDragStart={(event) => {
                  const ids = selected.has(id)
                    ? ordered.flatMap(({ items }) => items.filter((item) => selected.has(item.id)).map((item) => item.id))
                    : [id];
                  setDraggedIds(ids);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", id);
                }}
                onDragEnd={() => {
                  setDraggedIds([]);
                  setTarget(null);
                }}
                onDragOver={(event) => dragOver(event, projectId, position(event, index))}
                onDrop={(event) => drop(event, projectId, position(event, index))}
                className={cn(
                  "min-w-0",
                  grid ? "grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] rounded-xl border bg-card shadow-xs" : "flex items-center pr-2",
                  canEdit && !grid && "cursor-grab active:cursor-grabbing",
                  selected.has(id) && "bg-primary/5",
                  draggedIds.includes(id) && "opacity-45",
                  active && target.beforeId === id && (grid ? "ring-2 ring-primary" : "shadow-[inset_0_2px_0_var(--primary)]"),
                  active && target.beforeId === null && index === items.length - 1 && (grid ? "ring-2 ring-primary" : "shadow-[inset_0_-2px_0_var(--primary)]"),
                )}
              >
                {canEdit && !grid && (
                  <div className="flex shrink-0 items-center gap-1.5 pl-2">
                    <GripVertical className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <Checkbox aria-label={`Seleccionar ${label}`} checked={selected.has(id)} disabled={pending}
                      onCheckedChange={(checked) => select([id], checked === true)} />
                  </div>
                )}
                <div className={cn("min-w-0 flex-1", grid && "order-last col-span-2 row-start-2")}>{grid ? card : content}</div>
                {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon-xs" variant="ghost" disabled={pending} className={cn("shrink-0 text-muted-foreground", grid && "col-start-2 row-start-1 mr-1 mt-1")}
                        aria-label={`Configurar ${label}`}><MoreHorizontal /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {(selection.length === 0 || (selection.length === 1 && selected.has(id))) && (
                        <DropdownMenuItem onSelect={() => setRenaming({ id, title })}><Pencil /> Renombrar</DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => openAssignment("journey", selected.has(id) ? selection : [id])}>Asignar Journey</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => openAssignment("program", selected.has(id) ? selection : [id])}>Asignar programa</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => confirmRemoval(id, label)}><Trash2 /> Eliminar</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    );
  }

  const unassigned = ordered.find((group) => group.projectId === null);
  const journeys = ordered.filter((group) => group.projectId !== null);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2.5fr)_minmax(16rem,1fr)]" aria-busy={pending}>
      {canEdit && selection.length > 0 && (
        <div className="col-span-full flex flex-wrap items-center gap-2 rounded-lg border bg-subtle px-3 py-2">
          <span className="mr-auto text-xs font-medium">{selection.length} {selection.length === 1 ? "Challenge seleccionado" : "Challenges seleccionados"}</span>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => openAssignment("journey", selection)}><FolderInput /> Asignar Journey</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => openAssignment("program", selection)}><FolderInput /> Asignar programa</Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setSelected(new Set())}>Limpiar selección</Button>
        </div>
      )}
      <div className="grid min-w-0 gap-4">
        {journeys.map(renderGroup)}
        {journeys.length === 0 && (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Este programa aún no tiene journeys.</p>
        )}
      </div>
      <aside aria-label="Challenges sin asignar">{unassigned && renderGroup(unassigned)}</aside>
      <Dialog open={renaming !== null} onOpenChange={(open) => { if (!open && !pending) setRenaming(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Renombrar Challenge</DialogTitle>
            <DialogDescription>El código del Challenge se conserva.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault();
            if (!renaming || pending || !renaming.title.trim()) return;
            startTransition(async () => {
              const result = await updateResourceAction(renaming.id, { title: renaming.title.trim() });
              if (!result.ok) return void toast.error(result.error);
              setRenaming(null);
              toast.success("Challenge renombrado");
            });
          }}>
            <div className="grid gap-2">
              <Label htmlFor="challenge-rename">Nombre</Label>
              <Input id="challenge-rename" autoFocus required maxLength={200} disabled={pending}
                value={renaming?.title ?? ""} onChange={(event) => {
                  const title = event.target.value;
                  setRenaming((current) => current ? { ...current, title } : null);
                }} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)} disabled={pending}>Cancelar</Button>
              <Button type="submit" disabled={pending || !renaming?.title.trim()}>Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={assignment !== null} onOpenChange={(open) => { if (!open && !pending) setAssignment(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{assignment?.kind === "program" ? "Asignar programa" : "Asignar Journey"}</DialogTitle>
            <DialogDescription>
              {assignment?.kind === "program"
                ? `Los Challenges (${assignment.ids.length}) quedarán sin Journey en el programa de destino.`
                : `Elige un destino para los Challenges seleccionados (${assignment?.ids.length ?? 0}).`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="challenge-assignment-destination">Destino</Label>
            <FormSelect id="challenge-assignment-destination" value={destination} onChange={setDestination} disabled={pending}
              placeholder={assignment?.kind === "program" ? "Selecciona un programa" : "Selecciona un Journey"}
              options={assignment?.kind === "program" ? programs : [
                { value: UNASSIGNED, label: "Sin asignar" },
                ...journeys.flatMap((group) => group.projectId ? [{ value: group.projectId, label: group.title }] : []),
              ]} />
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setAssignment(null)}>Cancelar</Button>
            <Button disabled={destination === null || pending} onClick={confirmAssignment}>{pending ? "Asignando…" : "Asignar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
