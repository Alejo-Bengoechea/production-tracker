"use client";

import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { ClientDialog } from "@/components/programs/program-dialogs";
import { Field, FormSelect } from "@/components/shared/form-controls";
import { TypeIcon } from "@/components/shared/icons";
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
import { ACCESS_LEVELS, type AccessLevel, type Client, type PersonRole, type ResourceType, type UserRole } from "@/db/schema";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ACCESS_META, ENTITY_STATE_META, RESOURCE_TYPE_ICONS } from "@/lib/constants";
import { useAction } from "@/lib/use-action";
import { deleteConfiguredRoleAction, deleteTypeAction, moveCatalogItemAction, saveConfiguredRoleAction, saveTypeAction } from "@/server/actions/settings";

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

export function RolesManager({ userRoles, personRoles, usage, canEdit }: {
  userRoles: UserRole[];
  personRoles: PersonRole[];
  usage: Record<string, number>;
  canEdit: boolean;
}) {
  const [scope, setScope] = useState<"user" | "person">("user");
  const [editing, setEditing] = useState<{ role: UserRole | PersonRole | null } | null>(null);
  const confirmDelete = useDeleteConfirmation();
  const { pending, run } = useAction();
  const entries = scope === "user" ? userRoles : personRoles;
  const levels = new Map(userRoles.map(({ id, defaultAccess }) => [id, ACCESS_META[defaultAccess].label]));
  return (
    <div className="grid gap-4">
      <Tabs value={scope} onValueChange={(value) => { setScope(value === "person" ? "person" : "user"); setEditing(null); }}>
        <TabsList aria-label="Catálogos de roles">
          <TabsTrigger value="user">Usuarios</TabsTrigger>
          <TabsTrigger value="person">Personas asignables</TabsTrigger>
        </TabsList>
      <TabsContent value={scope} className="mt-4">
      <SettingsSection title={scope === "user" ? "Roles de usuarios" : "Roles de personas asignables"}
        description={scope === "user" ? "Roles de las cuentas de Netex y su nivel de acceso predeterminado."
          : "Nombres de roles para clientes y externos."}
        action={canEdit && <Button size="sm" onClick={() => setEditing({ role: null })}><Plus /> Nuevo rol</Button>}>
        <ul className={cn("divide-y rounded-xl border bg-card", pending && "opacity-60")}>
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{entry.name}</p>
                {scope === "user" && <p className="text-xs text-muted-foreground">{levels.get(entry.id)}</p>}
              </div>
              <span className="text-xs text-muted-foreground">{usage[entry.id] ?? 0} asignados</span>
              <RowActions canEdit={canEdit} onEdit={() => setEditing({ role: entry })}
                onDelete={() => usage[entry.id]
                  ? confirmDelete("No se puede eliminar el rol", null, "Reasigna primero las cuentas o personas que usan este rol.")
                  : confirmDelete(`¿Eliminar el rol «${entry.name}»?`, () => run(() => deleteConfiguredRoleAction(scope, entry.id), { success: "Rol eliminado" }))} />
            </li>
          ))}
          {!entries.length && <li className="px-4 py-6 text-sm text-muted-foreground">Todavía no hay roles en este catálogo.</li>}
        </ul>
        {editing && <RoleDialog key={editing.role?.id ?? "new"} scope={scope} role={editing.role} onClose={() => setEditing(null)} />}
      </SettingsSection>
      </TabsContent>
      </Tabs>
    </div>
  );
}

function RoleDialog({ scope, role, onClose }: { scope: "user" | "person"; role: UserRole | PersonRole | null; onClose: () => void }) {
  const [name, setName] = useState(role?.name ?? "");
  const [access, setAccess] = useState<AccessLevel>(role && "defaultAccess" in role ? role.defaultAccess : "viewer");
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{role ? "Editar rol" : "Nuevo rol"}</DialogTitle>
          <DialogDescription>{scope === "user" ? "Catálogo de usuarios de Netex." : "Catálogo de personas asignables."}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          run(() => saveConfiguredRoleAction(role?.id ?? null, scope === "user"
            ? { kind: scope, name, defaultAccess: access }
            : { kind: scope, name }), { success: "Rol guardado", onSuccess: onClose });
        }}>
          <Field label="Nombre" htmlFor="configured-role-name">
            <Input id="configured-role-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          {scope === "user"
            ? <Field label="Acceso predeterminado"><FormSelect value={access} onChange={(value) => setAccess((value ?? "viewer") as AccessLevel)}
                options={ACCESS_LEVELS.map((value) => ({ value, label: ACCESS_META[value].label }))} /></Field>
            : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={pending}>Guardar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Tipos de challenge ───────────────────────────────────────────────────────

export function TypesManager({
  types,
  usage,
  canEdit,
}: {
  types: ResourceType[];
  usage: Record<string, number>;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<{ type: ResourceType | null } | null>(null);
  const confirmDelete = useDeleteConfirmation();
  const { pending, run } = useAction();
  return (
    <SettingsSection
      title="Tipos de challenge"
      description="Formatos que produce el equipo."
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
              <p className="text-[13px] font-medium">{t.name}</p>
            </div>
            <span className="text-xs text-muted-foreground tabular">{usage[t.id] ?? 0} challenges</span>
            <RowActions
              canEdit={canEdit}
              first={i === 0}
              last={i === types.length - 1}
              onUp={() => run(() => moveCatalogItemAction(t.id, "up"))}
              onDown={() => run(() => moveCatalogItemAction(t.id, "down"))}
              onEdit={() => setEditing({ type: t })}
              onDelete={
                (usage[t.id] ?? 0) > 0
                  ? undefined
                  : () => confirmDelete(`¿Eliminar el tipo ${t.name}?`, () => run(() => deleteTypeAction(t.id), { success: "Tipo eliminado" }))
              }
            />
          </li>
        ))}
      </ul>
      {editing && <TypeDialog key={editing.type?.id ?? "new"} type={editing.type} onClose={() => setEditing(null)} />}
    </SettingsSection>
  );
}

function TypeDialog({ type, onClose }: { type: ResourceType | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: type?.name ?? "",
    icon: type?.icon ?? "file",
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{type ? "Editar tipo" : "Nuevo tipo de challenge"}</DialogTitle>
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
          <Field label="Nombre">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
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
      description="Áreas o unidades de negocio que solicitan los challenges. Su código puede formar parte de la codificación ({CLIENTE})."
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
                {c.name} ({c.code})
              </p>
              <p className="text-xs text-muted-foreground">{ENTITY_STATE_META[c.state].label}</p>
            </div>
            <span className="text-xs text-muted-foreground tabular">{usage[c.id] ?? 0} programas</span>
            {canEdit && (
              <ClientDialog client={c} programCount={usage[c.id] ?? 0}>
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
