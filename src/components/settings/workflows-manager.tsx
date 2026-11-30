"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { useState } from "react";
import { cn } from "cn";
import { Field, FormSelect } from "@/components/shared/form-controls";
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
import { Switch } from "@/components/ui/switch";
import type { Workflow } from "@/db/schema";
import { WORKFLOW_OWNER_LABEL, WORKFLOW_OWNERS, type WorkflowStep } from "@/lib/domain/workflow-definition";
import { useAction } from "@/lib/use-action";
import { deleteWorkflowAction, saveWorkflowAction, setDefaultWorkflowAction } from "@/server/actions/settings";
import { SettingsSection } from "./catalog-managers";

export function WorkflowsManager({
  workflows,
  usage,
  canEdit,
}: {
  workflows: Workflow[];
  usage: Record<string, number>;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<{ workflow: Workflow | null } | null>(null);
  const confirmDelete = useDeleteConfirmation();
  const { pending, run } = useAction();

  return (
    <SettingsSection
      title="Flujos de producción"
      description="Define las etapas, los pasos y quién se encarga de cada uno."
      action={canEdit && (
        <Button size="sm" onClick={() => setEditing({ workflow: null })}>
          <Plus /> Nuevo flujo
        </Button>
      )}
    >
      <ul className={cn("divide-y rounded-xl border bg-card", pending && "opacity-60")}>
        {workflows.map((w) => (
          <li key={w.id} className="flex items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[13px] font-medium">
                {w.name}
                {w.isDefault && <span className="rounded bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">Por defecto</span>}
              </p>
            </div>
            <span className="text-xs text-muted-foreground tabular">{w.stages.length ? `${w.stages.length} etapas` : "Sin configurar"} · {usage[w.id] ?? 0} challenges</span>
            {canEdit && (
              <div className="flex items-center gap-0.5">
                {!w.isDefault && (
                  <Button size="icon-xs" variant="ghost" title="Usar por defecto" aria-label="Usar por defecto" onClick={() => run(() => setDefaultWorkflowAction(w.id), { success: `«${w.name}» es el flujo por defecto` })}>
                    <Star />
                  </Button>
                )}
                <Button size="icon-xs" variant="ghost" aria-label="Editar flujo" onClick={() => setEditing({ workflow: w })}>
                  <Pencil />
                </Button>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Eliminar flujo"
                  className="hover:text-destructive"
                  onClick={() => confirmDelete(`¿Eliminar el flujo «${w.name}»?`, () => run(() => deleteWorkflowAction(w.id), { success: "Flujo eliminado" }))}
                >
                  <Trash2 />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing && <WorkflowDialog key={editing.workflow?.id ?? "new"} workflow={editing.workflow} onClose={() => setEditing(null)} />}
    </SettingsSection>
  );
}

function WorkflowDialog({ workflow, onClose }: { workflow: Workflow | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: workflow?.name ?? "",
    isDefault: workflow?.isDefault ?? false,
    stages: workflow?.stages ?? [],
  });
  const { pending, run } = useAction();
  const incomplete = !form.name.trim() || form.stages.some(({ steps }) => !steps.length || steps.some(({ name }) => !name.trim()));

  function editSteps(index: number, update: (steps: WorkflowStep[]) => WorkflowStep[]) {
    setForm((current) => ({
      ...current, stages: current.stages.map((stage, i) => i === index ? { steps: update(stage.steps) } : stage),
    }));
  }

  function move<T>(items: T[], from: number, to: number) {
    if (to < 0 || to >= items.length) return items;
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{workflow ? "Editar flujo" : "Nuevo flujo de producción"}</DialogTitle>
          <DialogDescription>El Tracker muestra las etapas y los pasos en el orden definido aquí.</DialogDescription>
        </DialogHeader>
        <form
          id="workflow-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (pending || incomplete) return;
            run(() => saveWorkflowAction(workflow?.id ?? null, form), {
              success: "Flujo guardado",
              onSuccess: onClose,
            });
          }}
        >
          <Field label="Nombre">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Por defecto">
            <label className="flex h-8 items-center gap-2 text-sm">
              <Switch checked={form.isDefault} onCheckedChange={(isDefault) => setForm({ ...form, isDefault })} />
              Usar en challenges nuevos
            </label>
          </Field>
          {form.stages.map(({ steps }, stageIndex) => (
            <fieldset key={stageIndex} className="grid gap-2 rounded-lg border p-3">
              <legend className="px-1 text-sm font-semibold">Etapa {stageIndex + 1}</legend>
              <div className="flex items-center justify-end gap-1">
                <Button type="button" size="icon-xs" variant="ghost" aria-label="Subir etapa" disabled={pending || stageIndex === 0}
                  onClick={() => setForm((f) => ({ ...f, stages: move(f.stages, stageIndex, stageIndex - 1) }))}><ArrowUp /></Button>
                <Button type="button" size="icon-xs" variant="ghost" aria-label="Bajar etapa" disabled={pending || stageIndex === form.stages.length - 1}
                  onClick={() => setForm((f) => ({ ...f, stages: move(f.stages, stageIndex, stageIndex + 1) }))}><ArrowDown /></Button>
                <Button type="button" size="icon-xs" variant="ghost" aria-label="Quitar etapa" disabled={pending}
                  onClick={() => setForm((f) => ({ ...f, stages: f.stages.filter((_, index) => index !== stageIndex) }))}><Trash2 /></Button>
              </div>
              {steps.map((step, index) => {
                const change = (patch: Partial<WorkflowStep>) => editSteps(stageIndex, (items) =>
                  items.map((item) => item.key === step.key ? { ...item, ...patch } : item));
                return <div key={step.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-md bg-subtle p-2">
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
                    <Field label={`Paso ${index + 1}`} htmlFor={`${step.key}-name`}>
                      <Input id={`${step.key}-name`} required maxLength={120} value={step.name} disabled={pending}
                        onChange={(e) => change({ name: e.target.value })} />
                    </Field>
                    <Field label="Responsable" htmlFor={`${step.key}-owner`}>
                      <FormSelect id={`${step.key}-owner`} value={step.owner} disabled={pending}
                        options={WORKFLOW_OWNERS.map((value) => ({ value, label: WORKFLOW_OWNER_LABEL[value] }))}
                        onChange={(owner) => { if (owner === "AMZ" || owner === "NTX") change({ owner }); }} />
                    </Field>
                    <Field label="Días laborables" htmlFor={`${step.key}-offset`}>
                      <Input id={`${step.key}-offset`} type="number" min={0} max={366} value={step.offset}
                        title="Días laborables desde el paso anterior" disabled={pending || (stageIndex === 0 && index === 0)}
                        onChange={(e) => change({ offset: Number(e.target.value) })} />
                    </Field>
                  </div>
                  <div className="flex items-end gap-0.5">
                    <Button type="button" size="icon-xs" variant="ghost" aria-label="Subir paso" disabled={pending || !index}
                      onClick={() => editSteps(stageIndex, (items) => move(items, index, index - 1))}><ArrowUp /></Button>
                    <Button type="button" size="icon-xs" variant="ghost" aria-label="Bajar paso" disabled={pending || index === steps.length - 1}
                      onClick={() => editSteps(stageIndex, (items) => move(items, index, index + 1))}><ArrowDown /></Button>
                    <Button type="button" size="icon-xs" variant="ghost" aria-label="Quitar paso" disabled={pending}
                      onClick={() => editSteps(stageIndex, (items) => items.filter((item) => item.key !== step.key))}><Trash2 /></Button>
                  </div>
                </div>;
              })}
              <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={pending}
                onClick={() => editSteps(stageIndex, (items) => [...items, { key: crypto.randomUUID(), name: "", owner: "NTX", offset: 0 }])}>
                <Plus /> Añadir paso
              </Button>
            </fieldset>
          ))}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={pending}
            onClick={() => setForm((current) => ({ ...current,
              stages: [...current.stages, { steps: [{ key: crypto.randomUUID(), name: "", owner: "NTX", offset: 0 }] }],
            }))}>
            <Plus /> Añadir etapa
          </Button>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="workflow-form" disabled={pending || incomplete}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
