"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "cn";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function SidebarShell({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  const [expanded, setExpanded] = useState(true);
  const label = expanded ? "Contraer menú lateral" : "Expandir menú lateral";

  return (
    <aside className={cn("flex shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground", expanded ? "w-60" : "w-10")}>
      <div className={cn("flex h-12 shrink-0 items-center", expanded ? "justify-between pr-1" : "justify-center")}>
        {expanded && heading}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0 text-muted-foreground"
          aria-label={label}
          aria-expanded={expanded}
          aria-controls="app-sidebar-content"
          title={label}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? <PanelLeftClose /> : <PanelLeftOpen />}
        </Button>
      </div>
      <div id="app-sidebar-content" className={cn("min-h-0 flex-1 flex-col", expanded ? "flex" : "hidden")}>
        {children}
      </div>
    </aside>
  );
}
