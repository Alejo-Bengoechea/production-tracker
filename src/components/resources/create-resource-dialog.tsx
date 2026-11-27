"use client";

import { CalendarClock, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { DateInput, Field, FormSelect } from "@/components/shared/form-controls";
import { PriorityIcon, StatusIcon, TypeIcon } from "@/components/shared/icons";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PRIORITIES, type Priority } from "@/db/schema";
import { LANGUAGES, PRIORITY_META } from "@/lib/constants";
import { formatDate } from "@/lib/domain/dates";
import { scheduleStages } from "@/lib/domain/scheduling";
import { ui, useUi, type CreateDefaults } from "@/lib/ui-store";
import { createResourceAction } from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";

interface FormState {
  title: string;
  description: string;
  typeId: string | null;
  programId: string | null;
  projectId: string | null;
  workflowId: string | null;
  statusId: string | null;
  priority: Priority;
  language: string;
  startDate: string | null;
  dueDate: string | null;
  estimatedHours: string;
  durationMinutes: string;
  externalCode: string;
  tags: string;
  assignments: Record<string, string | null>;
}

function initialState(lookups: Lookups, today: string): FormState {
  const type = lookups.types[0];
  const defaultStatus = lookups.statuses.find((s) => s.isDefault) ?? lookups.statuses[0];
  return {
    title: "",
    description: "",
    typeId: type?.id ?? null,
    programId: null,
    projectId: null,
    workflowId: type?.defaultWorkflowId ?? lookups.workflows.find((w) => w.isDefault)?.id ?? null,
    statusId: defaultStatus?.id ?? null,
    priority: "medium",
    language: "es",
    startDate: today,
    dueDate: null,
    estimatedHours: type ? String(type.defaultHours) : "",
    durationMinutes: "",
    externalCode: "",
    tags: "",
    assignments: {},
  };
}

/** Cada apertura monta un formulario nuevo (clave = nonce) con los valores por defecto del contexto. */
export function CreateResourceDialog({
  lookups,
  today,
  canCreate,
}: {
  lookups: Lookups;
  today: string;
  canCreate: boolean;
}) {
  const open = useUi((s) => s.createOpen);
  const nonce = useUi((s) => s.createNonce);
  const defaults = useUi((s) => s.createDefaults);
  if (!canCreate) {
    return (
      <Dialog open={open} onOpenChange={(o) => (o ? null : ui.closeCreate())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Acceso de solo lectura</DialogTitle>
            <DialogDescription>
              Tu usuario puede consultar la producción pero no crear recursos. Pide a un administrador que te asigne el nivel «Editor».
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => ui.closeCreate()}>Entendido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return <CreateResourceForm key={nonce} open={open} defaults={defaults} lookups={lookups} today={today} />;
}

function CreateResourceForm({
  open,
  defaults,
  lookups,
  today,
}: {
  open: boolean;
  defaults: CreateDefaults;
  lookups: Lookups;
  today: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => ({
    ...initialState(lookups, today),
    ...(defaults.programId ? { programId: defaults.programId } : {}),
    ...(defaults.projectId ? { projectId: defaults.projectId } : {}),
    ...(defaults.statusId ? { statusId: defaults.statusId } : {}),
    ...(defaults.dueDate ? { dueDate: defaults.dueDate } : {}),
    ...(defaults.priority ? { priority: defaults.priority as Priority } : {}),
  }));
  const [createAnother, setCreateAnother] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const workflow = lookups.workflows.find((w) => w.id === form.workflowId);
  const estimatedEnd = useMemo(() => {
    if (!workflow?.stages.length || !form.startDate) return null;
    const plan = scheduleStages(form.startDate, workflow.stages);
    return plan[plan.length - 1].plannedEnd;
  }, [workflow, form.startDate]);
  const lateRisk = estimatedEnd && form.dueDate && estimatedEnd > form.dueDate;

  const programOptions = lookups.programs
    .filter((p) => p.state !== "archived")
    .map((p) => ({
      value: p.id,
      label: `${p.code} · ${p.name}`,
      group: lookups.clients.find((c) => c.id === p.clientId)?.name,
    }));
  const projectOptions = lookups.projects
    .filter((p) => p.programId === form.programId)
    .map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }));
  const activeUsers = lookups.users.filter((u) => u.active && u.access !== "viewer");

  function onTypeChange(typeId: string | null) {
    const type = lookups.types.find((t) => t.id === typeId);
    setForm((f) => ({
      ...f,
      typeId,
      workflowId: type?.defaultWorkflowId ?? f.workflowId,
      estimatedHours: type ? String(type.defaultHours) : f.estimatedHours,
    }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.programId) return toast.error("Selecciona un programa.");
    if (!form.typeId) return toast.error("Selecciona un tipo de recurso.");
    startTransition(async () => {
      const res = await createResourceAction({
        title: form.title,
        description: form.description || null,
        typeId: form.typeId!,
        programId: form.programId!,
        projectId: form.projectId,
        workflowId: form.workflowId,
        statusId: form.statusId,
        priority: form.priority,
        language: form.language,
        startDate: form.startDate,
        dueDate: form.dueDate,
        estimatedHours: form.estimatedHours ? Number(form.estimatedHours) : null,
        durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
        externalCode: form.externalCode || null,
        tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
        assignments: form.assignments,
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Recurso ${res.data.code} creado`, {
        action: { label: "Abrir", onClick: () => router.push(`/recursos/${res.data.id}`) },
      });
      if (createAnother) {
        setForm((f) => ({ ...f, title: "", description: "", externalCode: "", tags: "" }));
      } else {
        ui.closeCreate();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : ui.closeCreate())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nuevo recurso formativo</DialogTitle>
          <DialogDescription>
            El código se genera automáticamente y las etapas se planifican según el flujo elegido.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" id="create-resource">
          <Input
            autoFocus
            required
            placeholder="Título del recurso (p. ej. «Seguridad en el muelle de carga»)"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            className="h-10 text-base font-medium"
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Tipo">
              <FormSelect
                value={form.typeId}
                onChange={onTypeChange}
                options={lookups.types.map((t) => ({ value: t.id, label: t.name, icon: <TypeIcon icon={t.icon} /> }))}
              />
            </Field>
            <Field label="Programa" className="sm:col-span-2">
              <FormSelect
                value={form.programId}
                onChange={(v) => setForm((f) => ({ ...f, programId: v, projectId: null }))}
                options={programOptions}
                placeholder="Selecciona un programa"
              />
            </Field>
            <Field label="Proyecto">
              <FormSelect
                value={form.projectId}
                onChange={(v) => set("projectId", v)}
                options={projectOptions}
                emptyLabel="Sin proyecto"
                disabled={!form.programId}
              />
            </Field>
            <Field label="Flujo de producción">
              <FormSelect
                value={form.workflowId}
                onChange={(v) => set("workflowId", v)}
                options={lookups.workflows.map((w) => ({ value: w.id, label: `${w.name} (${w.stages.length})` }))}
              />
            </Field>
            <Field label="Estado inicial">
              <FormSelect
                value={form.statusId}
                onChange={(v) => set("statusId", v)}
                options={lookups.statuses.map((s) => ({
                  value: s.id,
                  label: s.name,
                  icon: <StatusIcon category={s.category} color={s.color} />,
                }))}
              />
            </Field>
            <Field label="Prioridad">
              <FormSelect
                value={form.priority}
                onChange={(v) => set("priority", (v ?? "medium") as Priority)}
                options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label, icon: <PriorityIcon priority={p} /> }))}
              />
            </Field>
            <Field label="Inicio">
              <DateInput value={form.startDate} onChange={(v) => set("startDate", v)} />
            </Field>
            <Field label="Deadline">
              <DateInput value={form.dueDate} onChange={(v) => set("dueDate", v)} min={form.startDate ?? undefined} />
            </Field>
          </div>

          {estimatedEnd && (
            <div
              className={
                lateRisk
                  ? "flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs"
                  : "flex items-center gap-2 rounded-md border bg-subtle px-3 py-2 text-xs text-muted-foreground"
              }
            >
              {lateRisk ? <TriangleAlert className="size-3.5 text-warning" /> : <CalendarClock className="size-3.5" />}
              Fin estimado según el flujo: <strong className="text-foreground">{formatDate(estimatedEnd, "EEEE d MMM")}</strong>
              {lateRisk && " — supera el deadline indicado"}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Responsables</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {lookups.roles.map((role) => {
                const ordered = [
                  ...activeUsers.filter((u) => u.roleId === role.id),
                  ...activeUsers.filter((u) => u.roleId !== role.id),
                ];
                return (
                  <Field key={role.id} label={`${role.key} · ${role.name}`}>
                    <FormSelect
                      value={form.assignments[role.id] ?? null}
                      onChange={(v) => set("assignments", { ...form.assignments, [role.id]: v })}
                      emptyLabel="Sin asignar"
                      options={ordered.map((u) => ({
                        value: u.id,
                        label: u.name,
                        icon: <UserAvatar user={u} size="xs" />,
                        group: u.roleId === role.id ? role.name : "Otros",
                      }))}
                    />
                  </Field>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Horas estimadas">
              <Input type="number" min={0} step={0.5} value={form.estimatedHours} onChange={(e) => set("estimatedHours", e.target.value)} />
            </Field>
            <Field label="Duración (min)">
              <Input type="number" min={0} value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />
            </Field>
            <Field label="Idioma">
              <FormSelect value={form.language} onChange={(v) => set("language", v ?? "es")} options={LANGUAGES} />
            </Field>
            <Field label="Código externo / LMS">
              <Input value={form.externalCode} onChange={(e) => set("externalCode", e.target.value)} placeholder="LMS-12345" />
            </Field>
          </div>

          <Field label="Etiquetas" hint="Separadas por comas">
            <Input value={form.tags} onChange={(e) => set("tags", e.target.value)} placeholder="obligatorio, SCORM 1.2" />
          </Field>

          <Field label="Descripción / briefing">
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Objetivos de aprendizaje, público destinatario, materiales del SME…"
            />
          </Field>
        </form>
        <DialogFooter className="items-center sm:justify-between">
          <Label className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
            <Checkbox checked={createAnother} onCheckedChange={(v) => setCreateAnother(!!v)} />
            Crear otro a continuación
          </Label>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => ui.closeCreate()}>
              Cancelar
            </Button>
            <Button type="submit" form="create-resource" disabled={pending || !form.title.trim()}>
              {pending ? "Creando…" : "Crear recurso"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
