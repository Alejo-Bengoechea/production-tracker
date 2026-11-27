"use client";

import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const NONE = "__none__";

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  group?: string;
}

export function FormSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Seleccionar…",
  emptyLabel,
  className,
  size = "default",
  disabled,
}: {
  id?: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  options: SelectOption[];
  placeholder?: string;
  /** Si se indica, añade una opción para dejar el campo vacío. */
  emptyLabel?: string;
  className?: string;
  size?: "sm" | "default";
  disabled?: boolean;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  return (
    <Select
      value={value ? value : emptyLabel ? NONE : ""}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} className={cn("w-full bg-background", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-72">
        {emptyLabel && (
          <>
            <SelectItem value={NONE}>
              <span className="text-muted-foreground">{emptyLabel}</span>
            </SelectItem>
            <SelectSeparator />
          </>
        )}
        {groups.map((group) => (
          <SelectGroup key={group || "default"}>
            {group && <SelectLabel>{group}</SelectLabel>}
            {options
              .filter((o) => (o.group ?? "") === group)
              .map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.icon}
                  {o.label}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DateInput({
  value,
  onChange,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange"> & {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
}) {
  return (
    <Input
      type="date"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn("bg-background tabular", className)}
      {...props}
    />
  );
}

export function ColorPicker({
  value,
  onChange,
  palette,
}: {
  value: string;
  onChange: (value: string) => void;
  palette: string[];
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {palette.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Color ${color}`}
          onClick={() => onChange(color)}
          className={cn(
            "size-6 rounded-full border-2 transition-transform hover:scale-110",
            value.toLowerCase() === color.toLowerCase() ? "border-foreground" : "border-transparent",
          )}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}
