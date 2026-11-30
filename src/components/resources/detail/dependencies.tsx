"use client";

import { ArrowDownRight, ArrowUpRight, Plus, X } from "lucide-react";
import Link from "next/link";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { StateIcon } from "@/components/shared/icons";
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
import { CHALLENGE_STATE_META } from "@/lib/constants";
import { addDependencyAction, removeDependencyAction } from "@/server/actions/resources";
import type { ResourceDetail, ResourceOption } from "@/server/queries/resources";

type Dep = ResourceDetail["dependsOn"][number];

export function Dependencies({
  resourceId,
  dependsOn,
  blocking,
  options,
  today,
  canEdit,
}: {
  resourceId: string;
  dependsOn: Dep[];
  blocking: Dep[];
  options: ResourceOption[];
  today: string;
  canEdit: boolean;
}) {
  const confirmDelete = useDeleteConfirmation();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const excluded = new Set([resourceId, ...dependsOn.map((d) => d.id)]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Error");
    });

  const Item = ({ d, removable, direction }: { d: Dep; removable: boolean; direction: "in" | "out" }) => {
    const closed = d.state === "archived";
    return (
      <li className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-subtle">
        {direction === "in" ? (
          <ArrowDownRight className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <StateIcon state={d.state} />
        <span className="font-mono text-[11px] text-muted-foreground">{d.code}</span>
        <Link href={`/recursos/${d.id}`} className={cn("min-w-0 flex-1 truncate text-[13px] hover:underline", closed && "text-muted-foreground")}>
          {d.title}
        </Link>
        <span className="text-[11px] text-muted-foreground">{CHALLENGE_STATE_META[d.state].label}</span>
        <DueDate date={d.dueDate} today={today} closed={closed} className="w-16 text-right text-[11px]" />
        {removable && canEdit && (
          <button
            type="button"
            aria-label={`Quitar dependencia ${d.code}`}
            onClick={() => confirmDelete(`¿Quitar la dependencia con ${d.code}?`, () => run(() => removeDependencyAction(resourceId, d.id)))}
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
                  <CommandInput placeholder="Buscar challenge por código o título…" />
                  <CommandList className="max-h-72">
                    <CommandEmpty>Sin resultados.</CommandEmpty>
                    <CommandGroup>
                      {options
                        .filter((o) => !excluded.has(o.id))
                        .map((o) => (
                          <CommandItem
                            key={o.id}
                            value={`${o.code} ${o.title}`}
                            onSelect={() => {
                              setOpen(false);
                              run(() => addDependencyAction(resourceId, o.id));
                            }}
                          >
                            <StateIcon state={o.state} />
                            <span className="font-mono text-[11px] text-muted-foreground">{o.code}</span>
                            <span className="truncate">{o.title}</span>
                          </CommandItem>
                        ))}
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
          <p className="px-2 py-1 text-xs text-muted-foreground">Este challenge no depende de otros.</p>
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
