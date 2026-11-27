"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ColorPicker, DateInput, Field, FormSelect } from "@/components/shared/form-controls";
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
import { Textarea } from "@/components/ui/textarea";
import type { Client, EntityState, Program, Project } from "@/db/schema";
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
  clients,
  users,
  defaultClientId,
  children,
}: {
  program?: Program;
  clients: Client[];
  users: { id: string; name: string }[];
  defaultClientId?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    clientId: program?.clientId ?? defaultClientId ?? clients[0]?.id ?? "",
    name: program?.name ?? "",
    code: program?.code ?? "",
    description: program?.description ?? "",
    color: program?.color ?? PALETTE[11],
    state: program?.state ?? ("active" as EntityState),
    ownerId: program?.ownerId ?? null,
  }));
  const { pending, submit } = useSubmit(() => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{program ? "Editar programa" : "Nuevo programa formativo"}</DialogTitle>
          <DialogDescription>El código del programa forma parte de los códigos de sus recursos.</DialogDescription>
        </DialogHeader>
        <form
          id="program-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => saveProgramAction(program?.id ?? null, form), program ? "Programa actualizado" : "Programa creado");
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
                options={clients.map((c) => ({ value: c.id, label: `${c.code} · ${c.name}`, icon: <ColorDot color={c.color} /> }))}
              />
            </Field>
            <Field label="Responsable del programa">
              <FormSelect
                value={form.ownerId}
                onChange={(v) => setForm({ ...form, ownerId: v })}
                emptyLabel="Sin responsable"
                options={users.map((u) => ({ value: u.id, label: u.name }))}
              />
            </Field>
            <Field label="Estado">
              <FormSelect value={form.state} onChange={(v) => setForm({ ...form, state: (v ?? "active") as EntityState })} options={STATE_OPTIONS} />
            </Field>
          </div>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
          <Field label="Descripción">
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
        </form>
        <DialogFooter className="sm:justify-between">
          {program ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => {
                if (confirm(`¿Eliminar el programa ${program.code}? Solo es posible si no tiene recursos.`)) {
                  submit(() => deleteProgramAction(program.id), "Programa eliminado");
                }
              }}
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
  programId,
  programLabel,
  children,
}: {
  project?: Project;
  programId: string;
  programLabel: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    programId,
    name: project?.name ?? "",
    code: project?.code ?? "",
    description: project?.description ?? "",
    startDate: project?.startDate ?? null,
    endDate: project?.endDate ?? null,
    state: project?.state ?? ("active" as EntityState),
  }));
  const { pending, submit } = useSubmit(() => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{project ? "Editar proyecto" : "Nuevo proyecto"}</DialogTitle>
          <DialogDescription>Programa: {programLabel}</DialogDescription>
        </DialogHeader>
        <form
          id="project-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(() => saveProjectAction(project?.id ?? null, form), project ? "Proyecto actualizado" : "Proyecto creado");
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
          <div className="grid grid-cols-3 gap-3">
            <Field label="Inicio">
              <DateInput value={form.startDate} onChange={(v) => setForm({ ...form, startDate: v })} />
            </Field>
            <Field label="Fin">
              <DateInput value={form.endDate} onChange={(v) => setForm({ ...form, endDate: v })} />
            </Field>
            <Field label="Estado">
              <FormSelect value={form.state} onChange={(v) => setForm({ ...form, state: (v ?? "active") as EntityState })} options={STATE_OPTIONS} />
            </Field>
          </div>
          <Field label="Descripción">
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
        </form>
        <DialogFooter className="sm:justify-between">
          {project ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => {
                if (confirm(`¿Eliminar el proyecto ${project.code}? Sus recursos quedarán sin proyecto.`)) {
                  submit(() => deleteProjectAction(project.id), "Proyecto eliminado");
                }
              }}
            >
              <Trash2 /> Eliminar
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form="project-form" disabled={pending}>
            {project ? "Guardar cambios" : "Crear proyecto"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ClientDialog({ client, children }: { client?: Client; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    name: client?.name ?? "",
    code: client?.code ?? "",
    color: client?.color ?? PALETTE[5],
    contact: client?.contact ?? "",
  }));
  const { pending, submit } = useSubmit(() => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{client ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>Unidad de negocio o área que solicita los recursos.</DialogDescription>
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
          <Field label="Contacto / interlocutor">
            <Input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
          </Field>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter className="sm:justify-between">
          {client ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={() => {
                if (confirm(`¿Eliminar el cliente ${client.code}? Solo es posible si no tiene programas.`)) {
                  submit(() => deleteClientAction(client.id), "Cliente eliminado");
                }
              }}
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
