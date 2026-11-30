"use client";

import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";
import { PriorityIcon, StateIcon } from "@/components/shared/icons";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ENTITY_STATES, PRIORITIES, type EntityState, type Priority, type Role, type User } from "@/db/schema";
import { CHALLENGE_STATE_META, PRIORITY_META } from "@/lib/constants";
import { canEditChallengeDisplayState, type ChallengeDisplayState } from "@/lib/domain/challenge-state";

const triggerBase =
  "inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[13px] outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-accent disabled:pointer-events-none";

export function StatePicker({
  value,
  onChange,
  disabled,
  compact,
  className,
}: {
  value: ChallengeDisplayState;
  onChange: (state: EntityState) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(triggerBase, className)} disabled={disabled || !canEditChallengeDisplayState(value)} aria-label="Estado de visualización">
        <StateIcon state={value} />
        {!compact && <span className="truncate">{CHALLENGE_STATE_META[value].label}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52" align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Estado</DropdownMenuLabel>
        {ENTITY_STATES.map((s) => (
          <DropdownMenuItem key={s} onSelect={() => s !== value && onChange(s)}>
            <StateIcon state={s} />
            <span className="flex-1">{CHALLENGE_STATE_META[s].label}</span>
            {s === value && <Check className="size-3.5" />}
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
  const eligible = users.filter((u) => u.active);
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
      <DropdownMenuTrigger className={cn(triggerBase, className)} disabled={disabled} aria-label={label}>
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

/** Selector de múltiples opciones (p. ej. idiomas). */
export function MultiOptionPicker({
  value,
  options,
  onChange,
  disabled,
  label,
  placeholder = "—",
  className,
}: {
  value: string[];
  options: { value: string; label: string }[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  className?: string;
}) {
  const selected = options.filter((o) => value.includes(o.value));
  const toggle = (v: string) => {
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(triggerBase, className)} disabled={disabled}>
        <span className={cn("truncate", !selected.length && "text-muted-foreground")}>
          {selected.length ? selected.map((o) => o.label).join(", ") : placeholder}
        </span>
        <ChevronDown className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 w-56" align="start">
        {label && <DropdownMenuLabel className="text-xs text-muted-foreground">{label}</DropdownMenuLabel>}
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={(e) => { e.preventDefault(); toggle(o.value); }}>
            <span className="flex-1 truncate">{o.label}</span>
            {value.includes(o.value) && <Check className="size-3.5" />}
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
