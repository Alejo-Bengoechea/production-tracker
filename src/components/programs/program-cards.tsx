"use client";

import { GripVertical, Pencil } from "lucide-react";
import Link from "next/link";
import { startTransition, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ColorDot } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import type { Client, Program } from "@/db/schema";
import { ENTITY_STATE_META } from "@/lib/constants";
import { reorderProgramsAction } from "@/server/actions/programs";
import { ProgramDialog } from "./program-dialogs";

export interface ProgramCardItem {
  program: Program;
  challengeCount: number;
  stats: { total: number };
  projects: unknown[];
}

export function ProgramCards({
  clientId,
  items,
  clients,
  canEdit,
}: {
  clientId: string;
  items: ProgramCardItem[];
  clients: Client[];
  canEdit: boolean;
}) {
  const [ordered, setOrdered] = useState(items);
  const [showAll, setShowAll] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const snapshotRef = useRef(items);
  const droppedRef = useRef(false);
  const signature = items.map((item) => item.program.id).join(":");
  const [serverSignature, setServerSignature] = useState(signature);
  if (signature !== serverSignature) {
    setServerSignature(signature);
    setOrdered(items);
  }

  function moveBefore(targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    setOrdered((current) => {
      const from = current.findIndex((item) => item.program.id === draggedId);
      const to = current.findIndex((item) => item.program.id === targetId);
      if (from < 0 || to < 0) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function persistOrder() {
    droppedRef.current = true;
    const ids = ordered.map((item) => item.program.id);
    startTransition(async () => {
      const result = await reorderProgramsAction(clientId, ids);
      if (!result.ok) {
        setOrdered(snapshotRef.current);
        toast.error(result.error);
      }
    });
  }

  const itemsById = new Map(items.map((item) => [item.program.id, item]));
  const visible = ordered.map((item) => itemsById.get(item.program.id) ?? item)
    .filter(({ program }) => showAll || program.state === "active");
  const hiddenCount = items.filter(({ program }) => program.state !== "active").length;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {hiddenCount > 0 && (
        <div className="col-span-full flex items-center gap-2">
          <Button size="sm" variant="outline" aria-pressed={showAll} onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Mostrar solo activos" : `Mostrar archivados (${hiddenCount})`}
          </Button>
          {visible.length === 0 && <span className="text-xs text-muted-foreground">No hay programas activos.</span>}
        </div>
      )}
      {visible.map(({ program, challengeCount, projects }) => (
        <article
          key={program.id}
          draggable={canEdit}
          onDragStart={(event) => {
            if (!canEdit) return;
            snapshotRef.current = ordered;
            droppedRef.current = false;
            setDraggedId(program.id);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", program.id);
          }}
          onDragOver={(event) => {
            if (!canEdit || !draggedId) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            moveBefore(program.id);
          }}
          onDrop={(event) => {
            if (!canEdit || !draggedId) return;
            event.preventDefault();
            persistOrder();
          }}
          onDragEnd={() => {
            if (!droppedRef.current) setOrdered(snapshotRef.current);
            setDraggedId(null);
          }}
          className={cn(
            "flex min-h-36 flex-col rounded-xl border transition",
            program.state === "archived" && "border-dotted bg-muted/65 italic text-muted-foreground",
            canEdit && "cursor-grab active:cursor-grabbing",
            draggedId === program.id && "opacity-45 ring-2 ring-primary/30",
          )}
          style={program.state !== "archived"
            ? { backgroundColor: `color-mix(in srgb, ${program.color} 5%, var(--card))` }
            : undefined}
        >
          <div className="flex items-start gap-3 px-4 pt-4">
            <span className={cn("mt-1 h-8 w-1 rounded-full", program.state === "archived" && "opacity-60 grayscale")} style={{ backgroundColor: program.color }} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">{program.code}</span>
                <span className={cn("inline-flex items-center gap-1 rounded px-1.5 text-[10px] font-medium",
                  program.state === "active" && "bg-success/10 text-foreground",
                  program.state === "archived" && "bg-muted text-muted-foreground")}>
                  <ColorDot color={ENTITY_STATE_META[program.state].color} className={cn("size-1.5", program.state === "archived" && "grayscale")} />
                  {ENTITY_STATE_META[program.state].label}
                </span>
              </div>
              <Link href={`/programas/${program.id}`} draggable={false} className="block truncate text-[15px] font-semibold hover:underline">
                {program.name}
              </Link>
            </div>
            {canEdit && <GripVertical className="mt-1 size-4 shrink-0 text-muted-foreground" aria-label="Arrastrar programa" />}
            {canEdit && (
              <ProgramDialog
                program={program}
                challengeCount={challengeCount}
                clients={clients}
              >
                <Button size="icon-xs" variant="ghost" aria-label={`Editar ${program.name}`}>
                  <Pencil />
                </Button>
              </ProgramDialog>
            )}
          </div>
          <div className="mt-auto grid grid-cols-2 gap-3 border-t px-4 py-3 text-sm">
            <div>
              <p className="text-[11px] text-muted-foreground">Journeys</p>
              <p className="font-semibold tabular">{projects.length}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Challenges</p>
              <p className="font-semibold tabular">{challengeCount}</p>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
