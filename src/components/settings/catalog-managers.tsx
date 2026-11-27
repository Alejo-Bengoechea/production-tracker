"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { ClientDialog } from "@/components/programs/program-dialogs";
import { ColorPicker, Field, FormSelect } from "@/components/shared/form-controls";
import { StatusIcon, TypeIcon } from "@/components/shared/icons";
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
import { Textarea } from "@/components/ui/textarea";
import {
  STATUS_CATEGORIES,
  type Client,
  type ResourceType,
  type Role,
  type Status,
  type StatusCategory,
  type Workflow,
} from "@/db/schema";
import { PALETTE, RESOURCE_TYPE_ICONS, STATUS_CATEGORY_META } from "@/lib/constants";
import { useAction } from "@/lib/use-action";
import {
  deleteRoleAction,
  deleteStatusAction,
  deleteTypeAction,
  moveCatalogItemAction,
  saveRoleAction,
  saveStatusAction,
  saveTypeAction,
  setDefaultStatusAction,
} from "@/server/actions/settings";

export function SettingsSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function RowActions({
  canEdit,
  onUp,
  onDown,
  onEdit,
  onDelete,
  first,
  last,
  children,
}: {
  canEdit: boolean;
  onUp?: () => void;
  onDown?: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  first?: boolean;
  last?: boolean;
  children?: React.ReactNode;
}) {
  if (!canEdit) return null;
  return (
    <div className="flex items-center gap-0.5">
      {children}
      {onUp && (
        <Button size="icon-xs" variant="ghost" aria-label="Subir" disabled={first} onClick={onUp}>
          <ArrowUp />
        </Button>
      )}
      {onDown && (
        <Button size="icon-xs" variant="ghost" aria-label="Bajar" disabled={last} onClick={onDown}>
          <ArrowDown />
        </Button>
      )}
      <Button size="icon-xs" variant="ghost" aria-label="Editar" onClick={onEdit}>
        <Pencil />
      </Button>
      {onDelete && (
        <Button size="icon-xs" variant="ghost" aria-label="Eliminar" className="hover:text-destructive" onClick={onDelete}>
          <Trash2 />
        </Button>
      )}
    </div>
  );
}

// ─── Roles ───────────────────────────────────────────────────────────────────

export function RolesManager({ roles, usage, canEdit }: { roles: Role[]; usage: Record<string, { users: number; stages: number }>; canEdit: boolean }) {
  const [editing, setEditing] = useState<{ role: Role | null } | null>(null);
  const { pending, run } = useAction();
  return (
    <SettingsSection
      title="Roles de producción"
      description="Perfiles que intervienen en el flujo (DI, DG, QA…). Cada etapa tiene un rol responsable y cada recurso un responsable por rol."
      action={canEdit && (
        <Button size="sm" onClick={() => setEditing({ role: null })}>
          <Plus /> Nuevo rol
        </Button>
      )}
    >
      <ul className={cn("divide-y rounded-xl border bg-card", pending && "opacity-60")}>
        {roles.map((r, i) => (
          <li key={r.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-7 min-w-10 items-center justify-center rounded-md px-2 text-xs font-bold text-white" style={{ backgroundColor: r.color }}>
              {r.key}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">{r.name}</p>
              <p className="truncate text-xs text-muted-foreground">{r.description}</p>
            </div>
            <span className="text-xs text-muted-foreground tabular">
              {usage[r.id]?.users ?? 0} personas · {usage[r.id]?.stages ?? 0} etapas
            </span>
            <RowActions
              canEdit={canEdit}
              first={i === 0}
              last={i === roles.length - 1}
              onUp={() => run(() => moveCatalogItemAction("role", r.id, "up"))}
              onDown={() => run(() => moveCatalogItemAction("role", r.id, "down"))}
              onEdit={() => setEditing({ role: r })}
              onDelete={() => confirm(`¿Eliminar el rol ${r.key}?`) && run(() => deleteRoleAction(r.id), { success: "Rol eliminado" })}
            />
          </li>
        ))}
      </ul>
      {editing && <RoleDialog key={editing.role?.id ?? "new"} role={editing.role} onClose={() => setEditing(null)} />}
    </SettingsSection>
  );
}

function RoleDialog({ role, onClose }: { role: Role | null; onClose: () => void }) {
  const [form, setForm] = useState({
    key: role?.key ?? "",
    name: role?.name ?? "",
    description: role?.description ?? "",
    color: role?.color ?? PALETTE[1],
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{role ? "Editar rol" : "Nuevo rol"}</DialogTitle>
          <DialogDescription>La clave corta aparece en tablas y tarjetas (p. ej. DI, DG, QA, PM, SME).</DialogDescription>
        </DialogHeader>
        <form
          id="role-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveRoleAction(role?.id ?? null, form), { success: "Rol guardado", onSuccess: onClose });
          }}
        >
          <div className="grid grid-cols-4 gap-3">
            <Field label="Clave">
              <Input required maxLength={6} className="font-mono uppercase" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} />
            </Field>
            <Field label="Nombre" className="col-span-3">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
          </div>
          <Field label="Descripción">
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="role-form" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Estados ─────────────────────────────────────────────────────────────────

export function StatusesManager({ statuses, usage, canEdit }: { statuses: Status[]; usage: Record<string, number>; canEdit: boolean }) {
  const [editing, setEditing] = useState<{ status: Status | null } | null>(null);
  const [deleting, setDeleting] = useState<Status | null>(null);
  const { pending, run } = useAction();
  return (
    <SettingsSection
      title="Estados"
      description="Estados personalizables del tracker. La categoría determina el comportamiento: «Completado» marca la entrega y cierra las etapas; «En curso» arranca la etapa actual."
      action={canEdit && (
        <Button size="sm" onClick={() => setEditing({ status: null })}>
          <Plus /> Nuevo estado
        </Button>
      )}
    >
      <ul className={cn("divide-y rounded-xl border bg-card", pending && "opacity-60")}>
        {statuses.map((s, i) => (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
            <StatusIcon category={s.category} color={s.color} className="size-4" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[13px] font-medium">
                {s.name}
                {s.isDefault && <span className="rounded bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">Por defecto</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {STATUS_CATEGORY_META[s.category].label} · {STATUS_CATEGORY_META[s.category].description}
              </p>
            </div>
            <span className="text-xs text-muted-foreground tabular">{usage[s.id] ?? 0} recursos</span>
            <RowActions
              canEdit={canEdit}
              first={i === 0}
              last={i === statuses.length - 1}
              onUp={() => run(() => moveCatalogItemAction("status", s.id, "up"))}
              onDown={() => run(() => moveCatalogItemAction("status", s.id, "down"))}
              onEdit={() => setEditing({ status: s })}
              onDelete={() => setDeleting(s)}
            >
              {!s.isDefault && (
                <Button size="icon-xs" variant="ghost" aria-label="Marcar como estado por defecto" title="Estado por defecto para recursos nuevos" onClick={() => run(() => setDefaultStatusAction(s.id), { success: `«${s.name}» es ahora el estado por defecto` })}>
                  <Star />
                </Button>
              )}
            </RowActions>
          </li>
        ))}
      </ul>
      {editing && <StatusDialog key={editing.status?.id ?? "new"} status={editing.status} onClose={() => setEditing(null)} />}
      {deleting && (
        <DeleteStatusDialog status={deleting} statuses={statuses} inUse={usage[deleting.id] ?? 0} onClose={() => setDeleting(null)} />
      )}
    </SettingsSection>
  );
}

function StatusDialog({ status, onClose }: { status: Status | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: status?.name ?? "",
    color: status?.color ?? PALETTE[11],
    category: status?.category ?? ("started" as StatusCategory),
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{status ? "Editar estado" : "Nuevo estado"}</DialogTitle>
          <DialogDescription>Por ejemplo: «Pendiente de SME», «Traducción», «Validación legal».</DialogDescription>
        </DialogHeader>
        <form
          id="status-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveStatusAction(status?.id ?? null, form), { success: "Estado guardado", onSuccess: onClose });
          }}
        >
          <Field label="Nombre">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Categoría" hint={STATUS_CATEGORY_META[form.category].description}>
            <FormSelect
              value={form.category}
              onChange={(v) => setForm({ ...form, category: (v ?? "started") as StatusCategory })}
              options={STATUS_CATEGORIES.map((c) => ({
                value: c,
                label: STATUS_CATEGORY_META[c].label,
                icon: <StatusIcon category={c} color={form.color} />,
              }))}
            />
          </Field>
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="status-form" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteStatusDialog({ status, statuses, inUse, onClose }: { status: Status; statuses: Status[]; inUse: number; onClose: () => void }) {
  const others = statuses.filter((s) => s.id !== status.id);
  const [replacement, setReplacement] = useState<string | null>(others.find((s) => s.category === status.category)?.id ?? others[0]?.id ?? null);
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Eliminar «{status.name}»</DialogTitle>
          <DialogDescription>
            {inUse > 0 ? `${inUse} recursos tienen este estado. Elige a qué estado pasarán.` : "Ningún recurso usa este estado."}
          </DialogDescription>
        </DialogHeader>
        {inUse > 0 && (
          <Field label="Mover recursos a">
            <FormSelect
              value={replacement}
              onChange={setReplacement}
              options={others.map((s) => ({ value: s.id, label: s.name, icon: <StatusIcon category={s.category} color={s.color} /> }))}
            />
          </Field>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={pending} onClick={() => run(() => deleteStatusAction(status.id, replacement), { success: "Estado eliminado", onSuccess: onClose })}>
            Eliminar estado
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Tipos de recurso ────────────────────────────────────────────────────────

export function TypesManager({
  types,
  workflows,
  usage,
  canEdit,
}: {
  types: ResourceType[];
  workflows: Workflow[];
  usage: Record<string, number>;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<{ type: ResourceType | null } | null>(null);
  const { pending, run } = useAction();
  return (
    <SettingsSection
      title="Tipos de recurso"
      description="Formatos que produce el equipo. Cada tipo define su código (para la codificación), horas estimadas y flujo por defecto."
      action={canEdit && (
        <Button size="sm" onClick={() => setEditing({ type: null })}>
          <Plus /> Nuevo tipo
        </Button>
      )}
    >
      <ul className={cn("divide-y rounded-xl border bg-card", pending && "opacity-60")}>
        {types.map((t, i) => (
          <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-muted">
              <TypeIcon icon={t.icon} className="size-4 text-foreground" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">
                {t.name} <span className="font-mono text-xs text-muted-foreground">{t.code}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {t.defaultHours} h por defecto · Flujo: {workflows.find((w) => w.id === t.defaultWorkflowId)?.name ?? "por defecto"}
              </p>
            </div>
            <span className="text-xs text-muted-foreground tabular">{usage[t.id] ?? 0} recursos</span>
            <RowActions
              canEdit={canEdit}
              first={i === 0}
              last={i === types.length - 1}
              onUp={() => run(() => moveCatalogItemAction("type", t.id, "up"))}
              onDown={() => run(() => moveCatalogItemAction("type", t.id, "down"))}
              onEdit={() => setEditing({ type: t })}
              onDelete={() => confirm(`¿Eliminar el tipo ${t.name}?`) && run(() => deleteTypeAction(t.id), { success: "Tipo eliminado" })}
            />
          </li>
        ))}
      </ul>
      {editing && <TypeDialog key={editing.type?.id ?? "new"} type={editing.type} workflows={workflows} onClose={() => setEditing(null)} />}
    </SettingsSection>
  );
}

function TypeDialog({ type, workflows, onClose }: { type: ResourceType | null; workflows: Workflow[]; onClose: () => void }) {
  const [form, setForm] = useState({
    name: type?.name ?? "",
    code: type?.code ?? "",
    icon: type?.icon ?? "file",
    defaultHours: type?.defaultHours ?? 20,
    defaultWorkflowId: type?.defaultWorkflowId ?? null,
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{type ? "Editar tipo" : "Nuevo tipo de recurso"}</DialogTitle>
          <DialogDescription>Ejemplos: e-learning SCORM, vídeo, microlearning, simulación, gamificación.</DialogDescription>
        </DialogHeader>
        <form
          id="type-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveTypeAction(type?.id ?? null, form), { success: "Tipo guardado", onSuccess: onClose });
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <Field label="Nombre" className="col-span-2">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Código">
              <Input required maxLength={12} className="font-mono uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
            <Field label="Horas por defecto">
              <Input type="number" min={0} value={form.defaultHours} onChange={(e) => setForm({ ...form, defaultHours: Number(e.target.value) })} />
            </Field>
            <Field label="Flujo por defecto" className="col-span-2">
              <FormSelect
                value={form.defaultWorkflowId}
                onChange={(v) => setForm({ ...form, defaultWorkflowId: v })}
                emptyLabel="Flujo por defecto general"
                options={workflows.map((w) => ({ value: w.id, label: w.name }))}
              />
            </Field>
          </div>
          <Field label="Icono">
            <div className="flex flex-wrap gap-1.5">
              {RESOURCE_TYPE_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  aria-label={icon}
                  onClick={() => setForm({ ...form, icon })}
                  className={cn("flex size-8 items-center justify-center rounded-md border", form.icon === icon ? "border-primary bg-primary/10" : "hover:bg-accent")}
                >
                  <TypeIcon icon={icon} className="size-4 text-foreground" />
                </button>
              ))}
            </div>
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="type-form" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Clientes ────────────────────────────────────────────────────────────────

export function ClientsManager({ clients, usage, canEdit }: { clients: Client[]; usage: Record<string, number>; canEdit: boolean }) {
  return (
    <SettingsSection
      title="Clientes"
      description="Áreas o unidades de negocio que solicitan los recursos. Su código puede formar parte de la codificación ({CLIENTE})."
      action={canEdit && (
        <ClientDialog>
          <Button size="sm">
            <Plus /> Nuevo cliente
          </Button>
        </ClientDialog>
      )}
    >
      <ul className="divide-y rounded-xl border bg-card">
        {clients.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
            <ColorDot color={c.color} className="size-2.5" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">
                {c.name} <span className="font-mono text-xs text-muted-foreground">{c.code}</span>
              </p>
              {c.contact && <p className="text-xs text-muted-foreground">{c.contact}</p>}
            </div>
            <span className="text-xs text-muted-foreground tabular">{usage[c.id] ?? 0} programas</span>
            {canEdit && (
              <ClientDialog client={c}>
                <Button size="icon-xs" variant="ghost" aria-label={`Editar ${c.name}`}>
                  <Pencil />
                </Button>
              </ClientDialog>
            )}
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
