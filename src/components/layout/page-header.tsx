import { cn } from "cn";
import type { LucideIcon } from "lucide-react";

export function PageHeader({
  title,
  icon: Icon,
  children,
  className,
  before,
}: {
  title: React.ReactNode;
  icon?: LucideIcon;
  children?: React.ReactNode;
  className?: string;
  before?: React.ReactNode;
}) {
  return (
    <header
      className={cn(
        "flex h-12 shrink-0 items-center gap-3 border-b bg-background px-4",
        className,
      )}
    >
      {before}
      <div className="flex min-w-0 items-center gap-2">
        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
        <h1 className="truncate text-sm font-semibold">{title}</h1>
      </div>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}

export function PageBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-h-0 flex-1 overflow-auto scrollbar-thin", className)}>{children}</div>;
}
