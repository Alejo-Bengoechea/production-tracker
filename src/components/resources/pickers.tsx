"use client";

import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";
import { PriorityIcon, StatusIcon } from "@/components/shared/icons";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PRIORITIES, type Priority, type Role, type Status, type User, type WorkflowStage } from "@/db/schema";
import { PRIORITY_META } from "@/lib/constants";

const triggerBase =
  "inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[13px] outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-accent disabled:pointer-events-none";

export function StatusPicker({
  value,
  statuses,
  onChange,
  disabled,
  compact,
  className,
}: {
  value: string;
  statuses: Status[];
  onChange: (statusId: string) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const current = statuses.find((s) => s.id === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(triggerBase, className)} disabled={disabled} aria-label="Cambiar estado">
        {current && <StatusIcon category={current.category} color={current.color} />}
        {!compact && <span className="truncate">{current?.name ?? "—"}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52" align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Estado</DropdownMenuLabel>
        {statuses.map((s) => (
          <DropdownMenuItem key={s.id} onSelect={() => s.id !== value && onChange(s.id)}>
            <StatusIcon category={s.category} color={s.color} />
            <span className="flex-1">{s.name}</span>
            {s.id === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PriorityPicker({
  value,
  onChange,
  disabled,
  compact,
  className,
}: {
  value: Priority;
  onChange: (p: Priority) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(triggerBase, className)} disabled={disabled} aria-label="Cambiar prioridad">
        <PriorityIcon priority={value} />
        {!compact && <span className="truncate">{PRIORITY_META[value].label}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44" align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Prioridad</DropdownMenuLabel>
        {PRIORITIES.map((p) => (
          <DropdownMenuItem key={p} onSelect={() => p !== value && onChange(p)}>
            <PriorityIcon priority={p} />
            <span className="flex-1">{PRIORITY_META[p].label}</span>
            {p === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function UserPicker({
  value,
  users,
  role,
  onChange,
  disabled,
  compact,
  className,
  placeholder = "Sin asignar",
}: {
  value: string | null | undefined;
  users: Pick<User, "id" | "name" | "color" | "roleId" | "active" | "access">[];
  role?: Pick<Role, "id" | "name" | "key"> | null;
  onChange: (userId: string | null) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const current = users.find((u) => u.id === value);
  const eligible = users.filter((u) => u.active && u.access !== "viewer");
  const primary = role ? eligible.filter((u) => u.roleId === role.id) : eligible;
  const others = role ? eligible.filter((u) => u.roleId !== role.id) : [];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(triggerBase, className)}
        disabled={disabled}
        aria-label={role ? `Asignar ${role.name}` : "Asignar responsable"}
      >
        <UserAvatar user={current} size="sm" />
        {!compact && (
          <span className={cn("truncate", !current && "text-muted-foreground")}>{current?.name ?? placeholder}</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 w-56" align="start">
        {role && <DropdownMenuLabel className="text-xs text-muted-foreground">{role.key} · {role.name}</DropdownMenuLabel>}
        <DropdownMenuItem onSelect={() => value && onChange(null)}>
          <UserAvatar user={null} size="sm" />
          <span className="flex-1 text-muted-foreground">Sin asignar</span>
          {!value && <Check className="size-3.5" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {primary.map((u) => (
          <DropdownMenuItem key={u.id} onSelect={() => u.id !== value && onChange(u.id)}>
            <UserAvatar user={u} size="sm" />
            <span className="flex-1 truncate">{u.name}</span>
            {u.id === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
        {others.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">Otros perfiles</DropdownMenuLabel>
            {others.map((u) => (
              <DropdownMenuItem key={u.id} onSelect={() => u.id !== value && onChange(u.id)}>
                <UserAvatar user={u} size="sm" />
                <span className="flex-1 truncate">{u.name}</span>
                {u.id === value && <Check className="size-3.5" />}
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function StagePicker({
  value,
  stages,
  onChange,
  disabled,
  className,
}: {
  value: string | null;
  stages: Pick<WorkflowStage, "id" | "name" | "color">[];
  onChange: (stageId: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const index = stages.findIndex((s) => s.id === value);
  const current = stages[index];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(triggerBase, "gap-2", className)} disabled={disabled} aria-label="Cambiar etapa">
        {current ? (
          <>
            <span className="inline-block size-2 shrink-0 rounded-sm" style={{ backgroundColor: current.color }} />
            <span className="truncate">{current.name}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground tabular">
              {index + 1}/{stages.length}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60" align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Mover a etapa</DropdownMenuLabel>
        {stages.map((s, i) => (
          <DropdownMenuItem key={s.id} onSelect={() => s.id !== value && onChange(s.id)}>
            <span className="w-4 text-right text-[11px] text-muted-foreground tabular">{i + 1}</span>
            <span className="inline-block size-2 rounded-sm" style={{ backgroundColor: s.color }} />
            <span className="flex-1">{s.name}</span>
            {s.id === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Selector compacto genérico basado en menú (programa, tipo, flujo…). */
export function OptionPicker({
  value,
  options,
  onChange,
  disabled,
  label,
  placeholder = "—",
  allowEmpty,
  className,
}: {
  value: string | null;
  options: { value: string; label: string; icon?: React.ReactNode; hint?: string }[];
  onChange: (value: string | null) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  allowEmpty?: string;
  className?: string;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(triggerBase, className)} disabled={disabled}>
        {current?.icon}
        <span className={cn("truncate", !current && "text-muted-foreground")}>{current?.label ?? placeholder}</span>
        <ChevronDown className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 w-64" align="start">
        {label && <DropdownMenuLabel className="text-xs text-muted-foreground">{label}</DropdownMenuLabel>}
        {allowEmpty && (
          <>
            <DropdownMenuItem onSelect={() => value && onChange(null)}>
              <span className="flex-1 text-muted-foreground">{allowEmpty}</span>
              {!value && <Check className="size-3.5" />}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => o.value !== value && onChange(o.value)}>
            {o.icon}
            <span className="flex-1 truncate">{o.label}</span>
            {o.hint && <span className="text-[11px] text-muted-foreground">{o.hint}</span>}
            {o.value === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Fecha editable en línea con input nativo sin bordes. */
export function InlineDate({
  value,
  onChange,
  disabled,
  className,
  ariaLabel,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <input
      type="date"
      aria-label={ariaLabel}
      disabled={disabled}
      value={value ?? ""}
      onChange={(e) => {
        const v = e.target.value || null;
        if (v !== value) onChange(v);
      }}
      className={cn(
        "h-7 w-[7.5rem] rounded-md bg-transparent px-1.5 text-[13px] tabular outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60",
        !value && "text-muted-foreground/60",
        className,
      )}
    />
  );
}
