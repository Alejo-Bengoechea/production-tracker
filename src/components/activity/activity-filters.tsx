"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useTransition } from "react";
import { FormSelect } from "@/components/shared/form-controls";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Input } from "@/components/ui/input";

const ACTIONS = [
  { value: "created", label: "Creaciones" },
  { value: "updated", label: "Cambios de campos" },
  { value: "assigned", label: "Asignaciones" },
  { value: "stage", label: "Movimientos de etapa" },
  { value: "commented", label: "Comentarios" },
  { value: "deleted", label: "Eliminaciones" },
];

const ENTITIES = [
  { value: "resource", label: "Challenges" },
  { value: "program", label: "Programas" },
  { value: "project", label: "Journeys" },
  { value: "client", label: "Clientes" },
  { value: "user", label: "Usuarios" },
  { value: "workflow", label: "Flujos" },
  { value: "status", label: "Estados" },
  { value: "role", label: "Roles" },
  { value: "type", label: "Tipos" },
  { value: "settings", label: "Ajustes" },
];

const PERIODS = [
  { value: "1", label: "Últimas 24 h" },
  { value: "7", label: "Últimos 7 días" },
  { value: "30", label: "Últimos 30 días" },
  { value: "90", label: "Últimos 90 días" },
];

export function ActivityFilters({ users }: { users: { id: string; name: string; color: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(null);

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-pending={pending || undefined}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          defaultValue={params.get("q") ?? ""}
          placeholder="Buscar código o valor…"
          className="h-8 w-56 pl-7"
          onChange={(e) => {
            const v = e.target.value;
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => set("q", v.trim() || null), 300);
          }}
        />
      </div>
      <FormSelect
        className="w-48"
        value={params.get("usuario")}
        onChange={(v) => set("usuario", v)}
        emptyLabel="Todas las personas"
        placeholder="Persona"
        options={users.map((u) => ({ value: u.id, label: u.name, icon: <UserAvatar user={u} size="xs" /> }))}
      />
      <FormSelect className="w-48" value={params.get("accion")} onChange={(v) => set("accion", v)} emptyLabel="Todas las acciones" placeholder="Acción" options={ACTIONS} />
      <FormSelect className="w-40" value={params.get("entidad")} onChange={(v) => set("entidad", v)} emptyLabel="Todo" placeholder="Entidad" options={ENTITIES} />
      <FormSelect className="w-40" value={params.get("dias")} onChange={(v) => set("dias", v)} emptyLabel="Todo el historial" placeholder="Periodo" options={PERIODS} />
      {pending && <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />}
    </div>
  );
}
