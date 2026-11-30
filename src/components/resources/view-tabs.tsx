"use client";

import { CalendarDays, GanttChart, Sheet, Table2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import { VIEWS, type ViewKey } from "@/lib/constants";

const icons = { tabla: Table2, tracker: Sheet, calendario: CalendarDays, cronograma: GanttChart };

export function ViewTabs({ view }: { view: ViewKey }) {
  const searchParams = useSearchParams();

  return (
    <nav aria-label="Vista" className="flex items-center gap-0.5 rounded-lg bg-muted p-0.5">
      {VIEWS.map(({ value, label }) => {
        const params = new URLSearchParams(searchParams.toString());
        if (value === "tracker") params.delete("vista");
        else params.set("vista", value);
        const query = params.toString();
        const Icon = icons[value];
        return (
          <Link
            key={value}
            href={query ? `/recursos?${query}` : "/recursos"}
            scroll={false}
            aria-current={view === value ? "page" : undefined}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
              view === value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
