"use client";

import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import type { Priority } from "@/db/schema";
import {
  bulkUpdateAction,
  deleteResourcesAction,
  moveToStageAction,
  setAssignmentAction,
  updateResourceAction,
  type ResourcePatchValues,
} from "@/server/actions/resources";
import type { ActionResult } from "@/server/actions/run";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceRow } from "@/server/queries/resources";

type Action =
  | { type: "patch"; ids: string[]; patch: Partial<ResourceRow> }
  | { type: "assign"; ids: string[]; roleId: string; userId: string | null }
  | { type: "remove"; ids: string[] };

function reducer(rows: ResourceRow[], action: Action): ResourceRow[] {
  switch (action.type) {
    case "patch":
      return rows.map((r) => (action.ids.includes(r.id) ? { ...r, ...action.patch } : r));
    case "assign":
      return rows.map((r) => {
        if (!action.ids.includes(r.id)) return r;
        const assignments = { ...r.assignments };
        if (action.userId) assignments[action.roleId] = action.userId;
        else delete assignments[action.roleId];
        return { ...r, assignments };
      });
    case "remove":
      return rows.filter((r) => !action.ids.includes(r.id));
  }
}

/**
 * Filas de recursos con mutaciones optimistas: la UI cambia en el mismo frame y
 * el servidor confirma (o revierte con un aviso) al terminar la Server Action.
 */
export function useResourceRows(rows: ResourceRow[], lookups: Lookups) {
  const [optimisticRows, apply] = useOptimistic(rows, reducer);

  function mutate(action: Action, call: () => Promise<ActionResult<unknown>>, success?: string) {
    startTransition(async () => {
      apply(action);
      const res = await call();
      if (!res.ok) toast.error(res.error);
      else if (success) toast.success(success);
    });
  }

  function statusPatch(statusId: string): Partial<ResourceRow> {
    const status = lookups.statuses.find((s) => s.id === statusId);
    return {
      statusId,
      ...(status ? { statusCategory: status.category } : {}),
      ...(status?.category === "completed" ? { progress: 100 } : {}),
    };
  }

  return {
    rows: optimisticRows,
    update(id: string, patch: ResourcePatchValues, optimistic: Partial<ResourceRow> = {}) {
      const local: Partial<ResourceRow> = { ...(patch as Partial<ResourceRow>), ...optimistic };
      if (patch.statusId) Object.assign(local, statusPatch(patch.statusId));
      mutate({ type: "patch", ids: [id], patch: local }, () => updateResourceAction(id, patch));
    },
    setStatus(id: string, statusId: string) {
      mutate({ type: "patch", ids: [id], patch: statusPatch(statusId) }, () => updateResourceAction(id, { statusId }));
    },
    setPriority(id: string, priority: Priority) {
      mutate({ type: "patch", ids: [id], patch: { priority } }, () => updateResourceAction(id, { priority }));
    },
    setStage(id: string, stageId: string) {
      mutate({ type: "patch", ids: [id], patch: { currentStageId: stageId } }, () => moveToStageAction(id, stageId));
    },
    assign(id: string, roleId: string, userId: string | null) {
      mutate({ type: "assign", ids: [id], roleId, userId }, () => setAssignmentAction(id, roleId, userId));
    },
    bulk(ids: string[], patch: ResourcePatchValues) {
      const local: Partial<ResourceRow> = { ...(patch as Partial<ResourceRow>) };
      if (patch.statusId) Object.assign(local, statusPatch(patch.statusId));
      mutate(
        { type: "patch", ids, patch: local },
        () => bulkUpdateAction(ids, patch),
        `${ids.length} ${ids.length === 1 ? "recurso actualizado" : "recursos actualizados"}`,
      );
    },
    bulkAssign(ids: string[], roleId: string, userId: string | null) {
      mutate(
        { type: "assign", ids, roleId, userId },
        () => bulkUpdateAction(ids, { assign: { roleId, userId } }),
        `${ids.length} ${ids.length === 1 ? "recurso reasignado" : "recursos reasignados"}`,
      );
    },
    remove(ids: string[]) {
      mutate(
        { type: "remove", ids },
        () => deleteResourcesAction(ids),
        `${ids.length} ${ids.length === 1 ? "recurso eliminado" : "recursos eliminados"}`,
      );
    },
  };
}

export type ResourceRowsApi = ReturnType<typeof useResourceRows>;
