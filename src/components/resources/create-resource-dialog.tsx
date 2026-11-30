"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormSelect } from "@/components/shared/form-controls";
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
import { CHALLENGE_VERSION_PATTERN, LANGUAGES } from "@/lib/constants";
import { ui, useUi, type CreateDefaults } from "@/lib/ui-store";
import { createResourceAction } from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";
import { MultiOptionPicker } from "./pickers";

interface FormState {
  title: string;
  version: string;
  typeIds: string[];
  programId: string | null;
  projectId: string | null;
  workflowId: string | null;
  languages: string[];
  code: string;
}

function initialState(lookups: Lookups): FormState {
  const type = lookups.types[0];
  return {
    title: "",
    version: "1",
    typeIds: type ? [type.id] : [],
    programId: null,
    projectId: null,
    workflowId: lookups.workflows.find((workflow) => workflow.isDefault)?.id ?? null,
    languages: ["es"],
    code: "",
  };
}

/** Cada apertura monta un formulario nuevo (clave = nonce) con los valores por defecto del contexto. */
export function CreateResourceDialog({
  lookups,
  canCreate,
}: {
  lookups: Lookups;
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
              Tu usuario puede consultar la producción. Para crear challenges necesitas nivel Manager o superior.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => ui.closeCreate()}>Entendido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return <CreateResourceForm key={nonce} open={open} defaults={defaults} lookups={lookups} />;
}

function CreateResourceForm({
  open,
  defaults,
  lookups,
}: {
  open: boolean;
  defaults: CreateDefaults;
  lookups: Lookups;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => ({
    ...initialState(lookups),
    ...(defaults.programId ? { programId: defaults.programId } : {}),
    code: lookups.programs.find((p) => p.id === defaults.programId)?.defaultChallengeCode ?? "",
    projectId: lookups.projects.find((p) => p.id === defaults.projectId && p.programId === defaults.programId)?.id ?? null,
  }));
  const [createAnother, setCreateAnother] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const programOptions = lookups.programs
    .filter((p) => p.state !== "archived")
    .map((p) => {
      const client = lookups.clients.find((c) => c.id === p.clientId);
      return {
        value: p.id,
        label: `${p.code} · ${p.name}`,
        group: client ? `${client.name} (${client.code})` : undefined,
      };
    });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.programId) return toast.error("Selecciona un programa.");
    if (!form.typeIds.length) return toast.error("Selecciona un tipo de challenge.");
    if (!form.languages.length) return toast.error("Selecciona al menos un idioma.");
    startTransition(async () => {
      const res = await createResourceAction({
        title: form.title,
        version: form.version,
        typeId: form.typeIds[0],
        additionalTypeIds: form.typeIds.slice(1),
        programId: form.programId!,
        projectId: form.projectId,
        workflowId: form.workflowId,
        priority: "medium",
        languages: form.languages,
        code: form.code.trim() || undefined,
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Challenge ${res.data.code} creado`, {
        action: { label: "Abrir", onClick: () => router.push(`/recursos/${res.data.id}`) },
      });
      if (createAnother) {
        const defaultCode = lookups.programs.find((p) => p.id === form.programId)?.defaultChallengeCode ?? "";
        setForm((f) => ({ ...f, title: "", version: "1", code: defaultCode }));
      } else {
        ui.closeCreate();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : ui.closeCreate())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nuevo challenge</DialogTitle>
          <DialogDescription>Indica un código único o deja el campo vacío para generarlo automáticamente.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" id="create-resource">
          <Input
            autoFocus
            required
            placeholder="Título del challenge (p. ej. «Seguridad en el muelle de carga»)"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            className="h-10 text-base font-medium"
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Tipos">
              <MultiOptionPicker
                value={form.typeIds}
                onChange={(v) => set("typeIds", v)}
                options={lookups.types.map((t) => ({ value: t.id, label: t.name }))}
                placeholder="Selecciona uno o más tipos"
                className="h-9 w-full rounded-md border px-3"
              />
            </Field>
            <Field label="Programa" className="sm:col-span-2">
              <FormSelect
                value={form.programId}
                onChange={(v) => setForm((current) => {
                  const previousDefault = lookups.programs.find((p) => p.id === current.programId)?.defaultChallengeCode ?? "";
                  const nextDefault = lookups.programs.find((p) => p.id === v)?.defaultChallengeCode ?? "";
                  const code = current.code === previousDefault ? nextDefault : current.code;
                  return { ...current, programId: v, projectId: null, code };
                })}
                options={programOptions}
                placeholder="Selecciona un programa"
              />
            </Field>
            {form.programId && (
              <Field label="Journey (opcional)">
                <FormSelect
                  value={form.projectId}
                  onChange={(v) => set("projectId", v)}
                  emptyLabel="Sin asignar"
                  options={lookups.projects
                    .filter((project) => project.programId === form.programId)
                    .map((project) => ({ value: project.id, label: `${project.code} · ${project.name}` }))}
                />
              </Field>
            )}
            <Field label="Flujo de producción">
              <FormSelect value={form.workflowId} onChange={(id) => set("workflowId", id)}
                options={lookups.workflows.map(({ id, name }) => ({ value: id, label: name }))} emptyLabel="Flujo por defecto" />
            </Field>
            <Field label="Idiomas">
              <MultiOptionPicker
                value={form.languages}
                onChange={(v) => set("languages", v)}
                options={LANGUAGES}
                className="h-9 w-full rounded-md border px-3"
              />
            </Field>
            <Field label="Código">
              <Input value={form.code} onChange={(e) => set("code", e.target.value)} maxLength={40} placeholder="Se genera automáticamente si lo dejas vacío" />
            </Field>
            <Field label="Versión">
              <Input required inputMode="numeric" pattern={CHALLENGE_VERSION_PATTERN} title="Introduce un número entero positivo" value={form.version} onChange={(e) => set("version", e.target.value)} maxLength={20} />
            </Field>
          </div>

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
              {pending ? "Creando…" : "Crear challenge"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
