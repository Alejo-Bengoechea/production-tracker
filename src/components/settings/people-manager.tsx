"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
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
import { Switch } from "@/components/ui/switch";
import { PEOPLE_CATEGORIES, type PeopleCategory, type Person, type PersonRole } from "@/db/schema";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PALETTE, PEOPLE_CATEGORY_META } from "@/lib/constants";
import { useAction } from "@/lib/use-action";
import { deletePersonAction, savePersonAction } from "@/server/actions/settings";

export function PeopleManager({ people, roles, usage, canEdit }: { people: Person[]; roles: PersonRole[]; usage: Record<string, number>; canEdit: boolean }) {
  const [scope, setScope] = useState<"external" | "client">("client");
  const visible = people.filter((person) => (person.category === "client") === (scope === "client"));
  const roleById = new Map(roles.map((role) => [role.id, role]));
  const [editing, setEditing] = useState<{ person: Person | null } | null>(null);
  const confirmDelete = useDeleteConfirmation();
  const { pending, run } = useAction();
  return (
    <div className="grid gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Personas asignables</h2>
          <p className="text-sm text-muted-foreground">
            DI, DG, QA y clientes que se asignan en el Tracker de challenges. No inician sesión en la aplicación.
          </p>
        </div>
        {canEdit && (
          <Button size="sm" onClick={() => setEditing({ person: null })}>
            <Plus /> Nueva persona
          </Button>
        )}
      </div>
      <Tabs value={scope} onValueChange={(value) => { setScope(value === "client" ? "client" : "external"); setEditing(null); }}>
        <TabsList aria-label="Personas asignables">
          <TabsTrigger value="client">Clientes</TabsTrigger>
          <TabsTrigger value="external">Externos</TabsTrigger>
        </TabsList>
      <TabsContent value={scope} className="mt-3">
      <ul className={cn("divide-y rounded-xl border bg-card", pending && "opacity-60")}>
        {visible.map((p) => (
          <li key={p.id} className={cn("flex items-center gap-3 px-4 py-2.5", !p.active && "opacity-60")}>
            <ColorDot color={p.color} className="size-2.5" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">{p.name}</p>
              <p className="text-xs text-muted-foreground">{roleById.get(p.personRoleId ?? "")?.name ?? PEOPLE_CATEGORY_META[p.category].label}{!p.active ? " · Inactivo" : ""}</p>
            </div>
            <span className="text-xs text-muted-foreground tabular">{usage[p.id] ?? 0} challenges</span>
            {canEdit && (
              <div className="flex items-center gap-0.5">
                <Button size="icon-xs" variant="ghost" aria-label={`Editar ${p.name}`} onClick={() => setEditing({ person: p })}>
                  <Pencil />
                </Button>
                {(usage[p.id] ?? 0) === 0 && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Eliminar ${p.name}`}
                    className="hover:text-destructive"
                    onClick={() => confirmDelete(`¿Eliminar a ${p.name}?`, () => run(() => deletePersonAction(p.id), { success: "Persona eliminada" }))}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
        {!visible.length && <li className="px-4 py-6 text-sm text-muted-foreground">No hay personas en esta pestaña.</li>}
      </ul>
      </TabsContent>
      </Tabs>
      {editing && <PersonDialog key={editing.person?.id ?? "new"} person={editing.person} roles={roles} scope={scope} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PersonDialog({ person, roles, scope, onClose }: { person: Person | null; roles: PersonRole[]; scope: "client" | "external"; onClose: () => void }) {
  const [form, setForm] = useState({
    name: person?.name ?? "",
    personRoleId: person?.personRoleId ?? "",
    category: person?.category ?? (scope === "client" ? "client" : "DI") as PeopleCategory,
    color: person?.color ?? PALETTE[2],
    active: person?.active ?? true,
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{person ? "Editar persona" : "Nueva persona asignable"}</DialogTitle>
          <DialogDescription>Perfiles sin acceso a la aplicación, solo asignables en el Tracker de challenges.</DialogDescription>
        </DialogHeader>
        <form
          id="person-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => savePersonAction(person?.id ?? null, form), { success: "Persona guardada", onSuccess: onClose });
          }}
        >
          <Field label="Nombre">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Perfil de asignación">
            <FormSelect value={form.category}
              onChange={(value) => setForm({ ...form, category: (value ?? "DI") as PeopleCategory })}
              options={PEOPLE_CATEGORIES.filter((value) => person || (value === "client") === (scope === "client"))
                .map((value) => ({ value, label: PEOPLE_CATEGORY_META[value].label }))} />
          </Field>
          <Field label="Rol">
            <FormSelect
              value={form.personRoleId}
              onChange={(value) => setForm({ ...form, personRoleId: value ?? "" })}
              options={roles.map((role) => ({ value: role.id, label: role.name }))}
            />
          </Field>
          {!roles.length && <p className="text-xs text-muted-foreground">Crea primero un rol de personas en Configuración → Roles.</p>}
          <Field label="Color">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
          <Field label="Estado">
            <label className="flex h-8 items-center gap-2 text-sm">
              <Switch checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />
              {form.active ? "Activo" : "Inactivo"}
            </label>
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="person-form" disabled={pending || !form.personRoleId}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
