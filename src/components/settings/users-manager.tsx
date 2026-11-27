"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { ColorPicker, Field, FormSelect } from "@/components/shared/form-controls";
import { ColorDot } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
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
import { ACCESS_LEVELS, type AccessLevel, type Role, type User } from "@/db/schema";
import { ACCESS_META, PALETTE } from "@/lib/constants";
import { useAction } from "@/lib/use-action";
import { saveUserAction } from "@/server/actions/settings";

type Editing = { user: User | null } | null;

export function UsersManager({
  users,
  roles,
  canEdit,
  stats,
}: {
  users: User[];
  roles: Role[];
  canEdit: boolean;
  stats: Record<string, { open: number }>;
}) {
  const [editing, setEditing] = useState<Editing>(null);
  return (
    <div className="grid gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Usuarios</h2>
          <p className="text-sm text-muted-foreground">
            Personas del equipo, su rol de producción, nivel de acceso y capacidad semanal (base del cálculo de carga).
          </p>
        </div>
        {canEdit && (
          <Button size="sm" onClick={() => setEditing({ user: null })}>
            <Plus /> Nuevo usuario
          </Button>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-[13px]">
          <thead className="bg-subtle text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Persona</th>
              <th className="px-2 py-2 font-medium">Rol</th>
              <th className="px-2 py-2 font-medium">Acceso</th>
              <th className="px-2 py-2 text-right font-medium">Capacidad</th>
              <th className="px-2 py-2 text-right font-medium">Tareas abiertas</th>
              <th className="px-2 py-2 font-medium">Estado</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u) => {
              const role = roles.find((r) => r.id === u.roleId);
              return (
                <tr key={u.id} className={cn("hover:bg-subtle", !u.active && "opacity-60")}>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar user={u} size="md" />
                      <div className="min-w-0">
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    {role ? (
                      <span className="inline-flex items-center gap-1.5">
                        <ColorDot color={role.color} /> {role.key} · {role.name}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-2 py-2">{ACCESS_META[u.access].label}</td>
                  <td className="px-2 py-2 text-right tabular">{u.capacityHours} h/sem</td>
                  <td className="px-2 py-2 text-right tabular">{stats[u.id]?.open ?? 0}</td>
                  <td className="px-2 py-2">
                    <span className={cn("inline-flex items-center gap-1.5 text-xs", u.active ? "text-foreground" : "text-muted-foreground")}>
                      <span className={cn("size-1.5 rounded-full", u.active ? "bg-success" : "bg-muted-foreground")} />
                      {u.active ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="px-2 py-2">
                    {canEdit && (
                      <Button size="icon-xs" variant="ghost" aria-label={`Editar ${u.name}`} onClick={() => setEditing({ user: u })}>
                        <Pencil />
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editing && <UserDialog key={editing.user?.id ?? "new"} user={editing.user} roles={roles} onClose={() => setEditing(null)} />}
    </div>
  );
}

function UserDialog({ user, roles, onClose }: { user: User | null; roles: Role[]; onClose: () => void }) {
  const [form, setForm] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    roleId: user?.roleId ?? null,
    access: user?.access ?? ("editor" as AccessLevel),
    capacityHours: user?.capacityHours ?? 37.5,
    color: user?.color ?? PALETTE[0],
    active: user?.active ?? true,
  });
  const { pending, run } = useAction();

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{user ? `Editar ${user.name}` : "Nuevo usuario"}</DialogTitle>
          <DialogDescription>Los usuarios inactivos conservan su historial pero no pueden recibir asignaciones.</DialogDescription>
        </DialogHeader>
        <form
          id="user-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveUserAction(user?.id ?? null, form), { success: user ? "Usuario actualizado" : "Usuario creado", onSuccess: onClose });
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nombre">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Rol de producción">
              <FormSelect
                value={form.roleId}
                onChange={(v) => setForm({ ...form, roleId: v })}
                emptyLabel="Sin rol (coordinación)"
                options={roles.map((r) => ({ value: r.id, label: `${r.key} · ${r.name}`, icon: <ColorDot color={r.color} /> }))}
              />
            </Field>
            <Field label="Nivel de acceso">
              <FormSelect
                value={form.access}
                onChange={(v) => setForm({ ...form, access: (v ?? "editor") as AccessLevel })}
                options={ACCESS_LEVELS.map((a) => ({ value: a, label: ACCESS_META[a].label }))}
              />
            </Field>
            <Field label="Capacidad semanal (h)">
              <Input type="number" min={0} max={80} step={0.5} value={form.capacityHours} onChange={(e) => setForm({ ...form, capacityHours: Number(e.target.value) })} />
            </Field>
            <Field label="Estado">
              <label className="flex h-8 items-center gap-2 text-sm">
                <Switch checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />
                {form.active ? "Activo" : "Inactivo"}
              </label>
            </Field>
          </div>
          <p className="text-[11px] text-muted-foreground">{ACCESS_META[form.access].description}.</p>
          <Field label="Color del avatar">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="user-form" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
