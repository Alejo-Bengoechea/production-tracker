"use client";

import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import { TECHNICAL_ROLES, type TechnicalRole } from "@/lib/domain/production-roles";
import type { ChallengeStatus, EntityState, Priority } from "@/db/schema";
import { displayStateAfterStatusChange } from "@/lib/domain/challenge-state";
import {
  bulkUpdateAction,
  deleteResourcesAction,
  setAssignmentAction,
  updateResourceAction,
  type ResourcePatchValues,
} from "@/server/actions/resources";
import type { ActionResult } from "@/server/actions/run";
import type { ResourceRow } from "@/server/queries/resources";
import { updateChallengeAction } from "@/server/actions/challenges";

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
export function useResourceRows(rows: ResourceRow[]) {
  const [optimisticRows, apply] = useOptimistic(rows, reducer);

  function mutate(action: Action, call: () => Promise<ActionResult<unknown>>, success?: string) {
    startTransition(async () => {
      apply(action);
      const res = await call();
      if (!res.ok) toast.error(res.error);
      else if (success) toast.success(success);
    });
  }

  return {
    rows: optimisticRows,
    update(id: string, patch: ResourcePatchValues, optimistic: Partial<ResourceRow> = {}) {
      const local: Partial<ResourceRow> = { ...(patch as Partial<ResourceRow>), ...optimistic };
      mutate({ type: "patch", ids: [id], patch: local }, () => updateResourceAction(id, patch));
    },
    setState(id: string, state: EntityState) {
      mutate({ type: "patch", ids: [id], patch: { state } }, () => updateResourceAction(id, { state }));
    },
    setProductionStatus(row: ResourceRow, status: ChallengeStatus) {
      if (!row.production) return;
      const { id } = row.production;
      const state = displayStateAfterStatusChange(row.productionStatus, status) ?? row.state;
      mutate({ type: "patch", ids: [row.id], patch: { productionStatus: status, state } },
        () => updateChallengeAction(id, { status }));
    },
    setPriority(id: string, priority: Priority) {
      mutate({ type: "patch", ids: [id], patch: { priority } }, () => updateResourceAction(id, { priority }));
    },
    assign(id: string, roleId: string, userId: string | null) {
      mutate({ type: "assign", ids: [id], roleId, userId }, () => setAssignmentAction(id, roleId, userId));
    },
    assignProduction(row: ResourceRow, role: TechnicalRole, assignment: { userId: string | null; personId: string | null }) {
      if (!row.production) return;
      const fields = TECHNICAL_ROLES[role];
      const patch = { [fields.user]: assignment.userId, [fields.person]: assignment.personId };
      const { id } = row.production;
      mutate({ type: "patch", ids: [row.id], patch: { production: { ...row.production, ...patch } } },
        () => updateChallengeAction(id, patch));
    },
    bulk(ids: string[], patch: ResourcePatchValues) {
      const local: Partial<ResourceRow> = { ...(patch as Partial<ResourceRow>) };
      mutate(
        { type: "patch", ids, patch: local },
        () => bulkUpdateAction(ids, patch),
        `${ids.length} ${ids.length === 1 ? "challenge actualizado" : "challenges actualizados"}`,
      );
    },
    bulkAssign(ids: string[], roleId: string, userId: string | null) {
      mutate(
        { type: "assign", ids, roleId, userId },
        () => bulkUpdateAction(ids, { assign: { roleId, userId } }),
        `${ids.length} ${ids.length === 1 ? "challenge reasignado" : "challenges reasignados"}`,
      );
    },
    remove(ids: string[]) {
      mutate(
        { type: "remove", ids },
        () => deleteResourcesAction(ids),
        `${ids.length} ${ids.length === 1 ? "challenge eliminado" : "challenges eliminados"}`,
      );
    },
  };
}

export type ResourceRowsApi = ReturnType<typeof useResourceRows>;
