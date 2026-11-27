import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { daysBetween, dueLabel, formatDate } from "@/lib/domain/dates";

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", className)} style={{ backgroundColor: color }} />;
}

export function ProgressBar({
  value,
  color,
  className,
}: {
  value: number;
  color?: string;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={cn("h-full rounded-full transition-[width]", !color && (v === 100 ? "bg-success" : "bg-primary"))}
        style={{ width: `${v}%`, ...(color ? { backgroundColor: color } : {}) }}
      />
    </div>
  );
}

/** Deadline con semántica de color: vencido (rojo), próximo (ámbar). */
export function DueDate({
  date,
  today,
  closed,
  className,
  relative = true,
}: {
  date: string | null;
  today: string;
  closed?: boolean;
  className?: string;
  relative?: boolean;
}) {
  if (!date) return <span className={cn("text-muted-foreground/60", className)}>—</span>;
  const diff = daysBetween(today, date);
  const tone = closed
    ? "text-muted-foreground"
    : diff < 0
      ? "text-danger font-medium"
      : diff <= 3
        ? "text-warning font-medium"
        : "text-foreground/80";
  return (
    <span className={cn("tabular whitespace-nowrap", tone, className)} title={formatDate(date, "EEEE d 'de' MMMM yyyy")}>
      {relative && !closed ? dueLabel(date, today) : formatDate(date)}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-16 text-center", className)}>
      <div className="mb-1 flex size-10 items-center justify-center rounded-lg border bg-subtle">
        <Icon className="size-5 text-muted-foreground" />
      </div>
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border bg-background px-1 font-sans text-[10px] font-medium text-muted-foreground",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
