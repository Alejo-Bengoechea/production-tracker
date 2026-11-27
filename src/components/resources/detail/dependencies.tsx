"use client";

import { ArrowDownRight, ArrowUpRight, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { StatusIcon } from "@/components/shared/icons";
import { DueDate } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CLOSED_CATEGORIES } from "@/lib/constants";
import { addDependencyAction, removeDependencyAction } from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceDetail, ResourceOption } from "@/server/queries/resources";

type Dep = ResourceDetail["dependsOn"][number];

export function Dependencies({
  resourceId,
  dependsOn,
  blocking,
  options,
  lookups,
  today,
  canEdit,
}: {
  resourceId: string;
  dependsOn: Dep[];
  blocking: Dep[];
  options: ResourceOption[];
  lookups: Lookups;
  today: string;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const statusById = new Map(lookups.statuses.map((s) => [s.id, s]));
  const excluded = new Set([resourceId, ...dependsOn.map((d) => d.id)]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Error");
    });

  const Item = ({ d, removable, direction }: { d: Dep; removable: boolean; direction: "in" | "out" }) => {
    const status = statusById.get(d.statusId);
    const closed = status ? CLOSED_CATEGORIES.includes(status.category) : false;
    return (
      <li className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-subtle">
        {direction === "in" ? (
          <ArrowDownRight className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        {status && <StatusIcon category={status.category} color={status.color} />}
        <span className="font-mono text-[11px] text-muted-foreground">{d.code}</span>
        <Link href={`/recursos/${d.id}`} className={cn("min-w-0 flex-1 truncate text-[13px] hover:underline", closed && "text-muted-foreground")}>
          {d.title}
        </Link>
        <span className="text-[11px] text-muted-foreground">{status?.name}</span>
        <DueDate date={d.dueDate} today={today} closed={closed} className="w-16 text-right text-[11px]" />
        {removable && canEdit && (
          <button
            type="button"
            aria-label={`Quitar dependencia ${d.code}`}
            onClick={() => run(() => removeDependencyAction(resourceId, d.id))}
            className="invisible flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground group-hover:visible"
          >
            <X className="size-3" />
          </button>
        )}
      </li>
    );
  };

  return (
    <div className={cn("grid gap-3", pending && "opacity-60")}>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground">Depende de</p>
          {canEdit && (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button size="xs" variant="ghost">
                  <Plus /> Añadir dependencia
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-96 p-0" align="end">
                <Command>
                  <CommandInput placeholder="Buscar recurso por código o título…" />
                  <CommandList className="max-h-72">
                    <CommandEmpty>Sin resultados.</CommandEmpty>
                    <CommandGroup>
                      {options
                        .filter((o) => !excluded.has(o.id))
                        .map((o) => {
                          const status = statusById.get(o.statusId);
                          return (
                            <CommandItem
                              key={o.id}
                              value={`${o.code} ${o.title}`}
                              onSelect={() => {
                                setOpen(false);
                                run(() => addDependencyAction(resourceId, o.id));
                              }}
                            >
                              {status && <StatusIcon category={status.category} color={status.color} />}
                              <span className="font-mono text-[11px] text-muted-foreground">{o.code}</span>
                              <span className="truncate">{o.title}</span>
                            </CommandItem>
                          );
                        })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          )}
        </div>
        {dependsOn.length ? (
          <ul>{dependsOn.map((d) => <Item key={d.id} d={d} removable direction="in" />)}</ul>
        ) : (
          <p className="px-2 py-1 text-xs text-muted-foreground">Este recurso no depende de otros.</p>
        )}
      </div>
      {blocking.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Bloquea a</p>
          <ul>{blocking.map((d) => <Item key={d.id} d={d} removable={false} direction="out" />)}</ul>
        </div>
      )}
    </div>
  );
}
