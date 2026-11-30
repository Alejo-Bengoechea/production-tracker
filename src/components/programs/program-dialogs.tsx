"use client";

import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PROGRAM_STATES, type Client, type EntityState, type Program, type ProgramState, type Project } from "@/db/schema";
import { ENTITY_STATE_META, PALETTE } from "@/lib/constants";
import {
  deleteProgramAction,
  deleteProjectAction,
  saveProgramAction,
  saveProjectAction,
} from "@/server/actions/programs";
import { deleteClientAction, saveClientAction } from "@/server/actions/settings";
import type { ActionResult } from "@/server/actions/run";

const STATE_OPTIONS = (Object.keys(ENTITY_STATE_META) as EntityState[]).map((s) => ({
  value: s,
  label: ENTITY_STATE_META[s].label,
  icon: <ColorDot color={ENTITY_STATE_META[s].color} />,
}));

const PROGRAM_STATE_OPTIONS = STATE_OPTIONS.filter((option) => PROGRAM_STATES.some((state) => state === option.value));

function useDialogDraft<T>(initialForm: () => T) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initialForm);

  function changeOpen(next: boolean) {
    setForm(initialForm());
    setOpen(next);
  }

  return { open, setOpen: changeOpen, form, setForm };
}

function useSubmit(onDone: () => void) {
  const [pending, startTransition] = useTransition();
  const submit = (fn: () => Promise<ActionResult<unknown>>, success: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(success);
      onDone();
    });
  return { pending, submit };
}

export function ProgramDialog({
  program,
  challengeCount = 0,
  clients,
  defaultClientId,
  children,
}: {
  program?: Program;
  challengeCount?: number;
  clients: Client[];
  defaultClientId?: string;
  children: React.ReactNode;
}) {
  const initialForm = () => ({
    clientId: program?.clientId ?? defaultClientId ?? clients[0]?.id ?? "",
    name: program?.name ?? "",
    code: program?.code ?? "",
    color: program?.color ?? PALETTE[11],
    state: program?.state ?? ("active" as ProgramState),
    defaultChallengeCode: program?.defaultChallengeCode ?? "",
  });
  const { open, setOpen, form, setForm } = useDialogDraft(initialForm);
  const confirmDelete = useDeleteConfirmation();
  const { pending, submit } = useSubmit(() => setOpen(false));

  function save() {
    submit(
      () => saveProgramAction(program?.id ?? null, form),
      program ? "Programa actualizado" : "Programa creado",
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{program ? "Editar programa" : "Nuevo programa formativo"}</DialogTitle>
          <DialogDescription>El código del programa forma parte de los códigos de sus challenges.</DialogDescription>
        </DialogHeader>
        <form
          id="program-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <Field label="Nombre" className="col-span-2">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Código">
              <Input required value={form.code} maxLength={12} className="font-mono uppercase" onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cliente">
              <FormSelect
                value={form.clientId}
                onChange={(v) => setForm({ ...form, clientId: v ?? "" })}
                options={clients.map((c) => ({ value: c.id, label: `${c.name} (${c.code})`, icon: <ColorDot color={c.color} /> }))}
              />
            </Field>
            <Field label="Estado">
              <FormSelect value={form.state} onChange={(v) => setForm({ ...form, state: (v ?? "active") as ProgramState })} options={PROGRAM_STATE_OPTIONS} />
            </Field>
          </div>
          <Field label="Código de Challenge por defecto">
            <Input value={form.defaultChallengeCode} maxLength={200} onChange={(e) => setForm({ ...form, defaultChallengeCode: e.target.value })} />
          </Field>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter className="sm:justify-between">
          {program && challengeCount === 0 ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => confirmDelete(`¿Eliminar el programa ${program.code}?`, () => submit(() => deleteProgramAction(program.id), "Programa eliminado"))}
            >
              <Trash2 /> Eliminar
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form="program-form" disabled={pending}>
            {program ? "Guardar cambios" : "Crear programa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectDialog({
  project,
  challengeCount = 0,
  programId,
  programLabel,
  children,
}: {
  project?: Project;
  challengeCount?: number;
  programId: string;
  programLabel: string;
  children: React.ReactNode;
}) {
  const initialForm = () => ({
    programId,
    name: project?.name ?? "",
    code: project?.code ?? "",
    state: project?.state ?? ("active" as EntityState),
  });
  const { open, setOpen, form, setForm } = useDialogDraft(initialForm);
  const confirmDelete = useDeleteConfirmation();
  const { pending, submit } = useSubmit(() => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{project ? "Editar journey" : "Nuevo journey"}</DialogTitle>
          <DialogDescription>Programa: {programLabel}</DialogDescription>
        </DialogHeader>
        <form
          id="project-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => saveProjectAction(project?.id ?? null, form), project ? "Journey actualizado" : "Journey creado");
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <Field label="Nombre" className="col-span-2">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Código">
              <Input required value={form.code} maxLength={12} placeholder="P01" className="font-mono uppercase" onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
          </div>
          <Field label="Estado">
            <FormSelect value={form.state} onChange={(v) => setForm({ ...form, state: (v ?? "active") as EntityState })} options={STATE_OPTIONS} />
          </Field>
        </form>
        <DialogFooter className="sm:justify-between">
          {project && challengeCount === 0 ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => confirmDelete(`¿Eliminar el Journey ${project.code}?`, () => submit(() => deleteProjectAction(project.id), "Journey eliminado"))}
            >
              <Trash2 /> Eliminar
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form="project-form" disabled={pending}>
            {project ? "Guardar cambios" : "Crear journey"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ClientDialog({ client, programCount = 0, children }: { client?: Client; programCount?: number; children: React.ReactNode }) {
  const initialForm = () => ({
    name: client?.name ?? "",
    code: client?.code ?? "",
    color: client?.color ?? PALETTE[5],
    state: client?.state ?? ("active" as EntityState),
  });
  const { open, setOpen, form, setForm } = useDialogDraft(initialForm);
  const confirmDelete = useDeleteConfirmation();
  const { pending, submit } = useSubmit(() => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{client ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>Unidad de negocio o área que solicita los challenges.</DialogDescription>
        </DialogHeader>
        <form
          id="client-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => saveClientAction(client?.id ?? null, form), client ? "Cliente actualizado" : "Cliente creado");
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <Field label="Nombre" className="col-span-2">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Código">
              <Input required value={form.code} maxLength={12} className="font-mono uppercase" onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
          </div>
          <Field label="Estado">
            <FormSelect value={form.state} onChange={(v) => setForm({ ...form, state: (v ?? "active") as EntityState })} options={STATE_OPTIONS} />
          </Field>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter className="sm:justify-between">
          {client && programCount === 0 ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => confirmDelete(`¿Eliminar el cliente ${client.code}?`, () => submit(() => deleteClientAction(client.id), "Cliente eliminado"))}
            >
              <Trash2 /> Eliminar
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form="client-form" disabled={pending}>
            {client ? "Guardar cambios" : "Crear cliente"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
