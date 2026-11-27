import type { NextRequest } from "next/server";
import { PRIORITY_META } from "@/lib/constants";
import { parseFilters } from "@/lib/filters";
import { getCurrentUser } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";
import { listResources } from "@/server/queries/resources";

/** Exporta a CSV (Excel-compatible) los recursos que cumplen los filtros de la URL. */
export async function GET(request: NextRequest) {
  await getCurrentUser();
  const filters = parseFilters(Object.fromEntries(request.nextUrl.searchParams.entries()));
  const [rows, lookups] = await Promise.all([listResources(filters), getLookups()]);

  const name = <T extends { id: string }>(list: T[], id: string | null | undefined, key: keyof T) =>
    (id ? (list.find((x) => x.id === id)?.[key] as string | undefined) : undefined) ?? "";

  const header = [
    "Código",
    "Código externo",
    "Título",
    "Tipo",
    "Cliente",
    "Programa",
    "Proyecto",
    "Estado",
    "Etapa",
    "Prioridad",
    ...lookups.roles.map((r) => `Responsable ${r.key}`),
    "Solicitud",
    "Inicio",
    "Deadline",
    "Entrega",
    "Horas estimadas",
    "Duración (min)",
    "Idioma",
    "Progreso (%)",
    "Etiquetas",
  ];

  const stageName = (workflowId: string, stageId: string | null) =>
    lookups.workflows.find((w) => w.id === workflowId)?.stages.find((s) => s.id === stageId)?.name ?? "";

  const lines = rows.map((r) => [
    r.code,
    r.externalCode ?? "",
    r.title,
    name(lookups.types, r.typeId, "name"),
    name(lookups.clients, r.clientId, "name"),
    name(lookups.programs, r.programId, "name"),
    name(lookups.projects, r.projectId, "name"),
    name(lookups.statuses, r.statusId, "name"),
    stageName(r.workflowId, r.currentStageId),
    PRIORITY_META[r.priority].label,
    ...lookups.roles.map((role) => name(lookups.users, r.assignments[role.id], "name")),
    r.requestedAt ?? "",
    r.startDate ?? "",
    r.dueDate ?? "",
    r.deliveredAt ?? "",
    String(r.estimatedHours).replace(".", ","),
    r.durationMinutes ?? "",
    r.language,
    r.progress,
    r.tags.join(", "),
  ]);

  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Separador ";" y BOM UTF-8 para que Excel en español lo abra correctamente.
  const csv = "﻿" + [header, ...lines].map((line) => line.map(escape).join(";")).join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="recursos-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
