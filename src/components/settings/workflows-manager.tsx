"use client";

import { ArrowDown, ArrowUp, Copy, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { ColorPicker, Field, FormSelect } from "@/components/shared/form-controls";
import { ColorDot } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Role, Workflow, WorkflowStage } from "@/db/schema";
import { PALETTE } from "@/lib/constants";
import { useAction } from "@/lib/use-action";
import {
  deleteStageAction,
  deleteWorkflowAction,
  moveStageAction,
  saveStageAction,
  saveWorkflowAction,
  setDefaultWorkflowAction,
} from "@/server/actions/settings";
import { SettingsSection } from "./catalog-managers";

type WorkflowWithStages = Workflow & { stages: WorkflowStage[] };

export function WorkflowsManager({
  workflows,
  roles,
  usage,
  canEdit,
}: {
  workflows: WorkflowWithStages[];
  roles: Role[];
  usage: Record<string, number>;
  canEdit: boolean;
}) {
  const [editingWorkflow, setEditingWorkflow] = useState<{ workflow: Workflow | null; copyFrom?: string } | null>(null);
  const [editingStage, setEditingStage] = useState<{ workflowId: string; stage: WorkflowStage | null } | null>(null);
  const { pending, run } = useAction();

  return (
    <SettingsSection
      title="Flujos de producción"
      description="Plantillas de etapas. Al crear un recurso se instancian sus etapas y se planifican en días laborables a partir de la fecha de inicio. Los cambios aplican a recursos nuevos o al cambiar de flujo."
      action={canEdit && (
        <Button size="sm" onClick={() => setEditingWorkflow({ workflow: null })}>
          <Plus /> Nuevo flujo
        </Button>
      )}
    >
      <div className={cn("grid gap-4", pending && "opacity-60")}>
        {workflows.map((w) => {
          const totalDays = w.stages.reduce((s, x) => s + x.durationDays, 0);
          return (
            <section key={w.id} className="rounded-xl border bg-card">
              <header className="flex items-start gap-3 border-b px-4 py-3">
                <div className="min-w-0 flex-1">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    {w.name}
                    {w.isDefault && <span className="rounded bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">Por defecto</span>}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {w.description ? `${w.description} · ` : ""}
                    {w.stages.length} etapas · {totalDays} días laborables · {usage[w.id] ?? 0} recursos
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-0.5">
                    {!w.isDefault && (
                      <Button size="icon-xs" variant="ghost" title="Usar por defecto" aria-label="Usar por defecto" onClick={() => run(() => setDefaultWorkflowAction(w.id), { success: `«${w.name}» es el flujo por defecto` })}>
                        <Star />
                      </Button>
                    )}
                    <Button size="icon-xs" variant="ghost" title="Duplicar" aria-label="Duplicar flujo" onClick={() => setEditingWorkflow({ workflow: null, copyFrom: w.id })}>
                      <Copy />
                    </Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Editar flujo" onClick={() => setEditingWorkflow({ workflow: w })}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Eliminar flujo"
                      className="hover:text-destructive"
                      onClick={() => confirm(`¿Eliminar el flujo «${w.name}»?`) && run(() => deleteWorkflowAction(w.id), { success: "Flujo eliminado" })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </header>

              {/* Mini diagrama del flujo: cada etapa ocupa un ancho proporcional a su duración. */}
              {w.stages.length > 0 && (
                <div className="flex gap-0.5 px-4 pt-3" aria-hidden>
                  {w.stages.map((s) => (
                    <div key={s.id} className="h-1.5 rounded-full" style={{ flexGrow: s.durationDays, backgroundColor: s.color }} title={s.name} />
                  ))}
                </div>
              )}

              <ol className="divide-y px-2 py-2">
                {w.stages.map((s, i) => {
                  const role = roles.find((r) => r.id === s.roleId);
                  return (
                    <li key={s.id} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-subtle">
                      <span className="flex size-5 items-center justify-center rounded text-[10px] font-semibold text-white" style={{ backgroundColor: s.color }}>
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px]">{s.name}</span>
                      {role ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <ColorDot color={role.color} /> {role.key}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sin rol</span>
                      )}
                      <span className="w-16 text-right text-xs text-muted-foreground tabular">{s.durationDays} d</span>
                      {canEdit && (
                        <div className="flex items-center gap-0.5">
                          <Button size="icon-xs" variant="ghost" aria-label="Subir etapa" disabled={i === 0} onClick={() => run(() => moveStageAction(s.id, "up"))}>
                            <ArrowUp />
                          </Button>
                          <Button size="icon-xs" variant="ghost" aria-label="Bajar etapa" disabled={i === w.stages.length - 1} onClick={() => run(() => moveStageAction(s.id, "down"))}>
                            <ArrowDown />
                          </Button>
                          <Button size="icon-xs" variant="ghost" aria-label="Editar etapa" onClick={() => setEditingStage({ workflowId: w.id, stage: s })}>
                            <Pencil />
                          </Button>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="Eliminar etapa"
                            className="hover:text-destructive"
                            onClick={() => confirm(`¿Eliminar la etapa «${s.name}»?`) && run(() => deleteStageAction(s.id), { success: "Etapa eliminada" })}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
              {canEdit && (
                <div className="border-t px-4 py-2">
                  <Button size="xs" variant="ghost" onClick={() => setEditingStage({ workflowId: w.id, stage: null })}>
                    <Plus /> Añadir etapa
                  </Button>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {editingWorkflow && (
        <WorkflowDialog
          key={editingWorkflow.workflow?.id ?? `new-${editingWorkflow.copyFrom ?? ""}`}
          workflow={editingWorkflow.workflow}
          copyFrom={editingWorkflow.copyFrom}
          workflows={workflows}
          onClose={() => setEditingWorkflow(null)}
        />
      )}
      {editingStage && (
        <StageDialog
          key={editingStage.stage?.id ?? "new"}
          workflowId={editingStage.workflowId}
          stage={editingStage.stage}
          roles={roles}
          onClose={() => setEditingStage(null)}
        />
      )}
    </SettingsSection>
  );
}

function WorkflowDialog({
  workflow,
  copyFrom,
  workflows,
  onClose,
}: {
  workflow: Workflow | null;
  copyFrom?: string;
  workflows: WorkflowWithStages[];
  onClose: () => void;
}) {
  const source = workflows.find((w) => w.id === copyFrom);
  const [form, setForm] = useState({
    name: workflow?.name ?? (source ? `${source.name} (copia)` : ""),
    description: workflow?.description ?? source?.description ?? "",
  });
  const [copy, setCopy] = useState<string | null>(copyFrom ?? null);
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{workflow ? "Editar flujo" : "Nuevo flujo de producción"}</DialogTitle>
          <DialogDescription>Puedes partir de las etapas de un flujo existente.</DialogDescription>
        </DialogHeader>
        <form
          id="workflow-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveWorkflowAction(workflow?.id ?? null, form, workflow ? null : copy), {
              success: "Flujo guardado",
              onSuccess: onClose,
            });
          }}
        >
          <Field label="Nombre">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Descripción">
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          {!workflow && (
            <Field label="Copiar etapas de">
              <FormSelect value={copy} onChange={setCopy} emptyLabel="Empezar vacío" options={workflows.map((w) => ({ value: w.id, label: `${w.name} (${w.stages.length} etapas)` }))} />
            </Field>
          )}
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="workflow-form" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StageDialog({
  workflowId,
  stage,
  roles,
  onClose,
}: {
  workflowId: string;
  stage: WorkflowStage | null;
  roles: Role[];
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: stage?.name ?? "",
    roleId: (stage ? stage.roleId : (roles[0]?.id ?? null)) as string | null,
    durationDays: stage?.durationDays ?? 2,
    color: stage?.color ?? PALETTE[0],
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{stage ? "Editar etapa" : "Nueva etapa"}</DialogTitle>
          <DialogDescription>El rol responsable determina quién recibe la tarea de esta etapa en cada recurso.</DialogDescription>
        </DialogHeader>
        <form
          id="stage-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveStageAction(workflowId, stage?.id ?? null, form), { success: "Etapa guardada", onSuccess: onClose });
          }}
        >
          <Field label="Nombre">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="p. ej. Locución, Traducción, Validación SME" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rol responsable">
              <FormSelect
                value={form.roleId}
                onChange={(v) => setForm({ ...form, roleId: v })}
                emptyLabel="Sin rol"
                options={roles.map((r) => ({ value: r.id, label: `${r.key} · ${r.name}`, icon: <ColorDot color={r.color} /> }))}
              />
            </Field>
            <Field label="Duración (días laborables)">
              <Input type="number" min={1} max={120} value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="stage-form" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
