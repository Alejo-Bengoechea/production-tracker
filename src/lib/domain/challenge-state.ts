import { ENTITY_STATES, type ChallengeStatus } from "@/db/schema";

export const INITIAL_PRODUCTION_STATUS: ChallengeStatus = "backlog";
export const FINAL_PRODUCTION_STATUS: ChallengeStatus = "done";
export const CHALLENGE_DISPLAY_STATES = ["in_production", ...ENTITY_STATES] as const;
export type ChallengeDisplayState = (typeof CHALLENGE_DISPLAY_STATES)[number];

export function isInProduction(status: ChallengeStatus) {
  return status !== FINAL_PRODUCTION_STATUS;
}

export function canEditChallengeDisplayState(state: ChallengeDisplayState) {
  return state !== "in_production";
}

export function displayStateAfterStatusChange(previous: ChallengeStatus, next: ChallengeStatus): ChallengeDisplayState | null {
  if (previous === next) return null;
  return isInProduction(next) ? "in_production" : "active";
}

export function challengeAssignees(
  challenge: { pmId: string | null; diUserId: string | null; dgUserId: string | null; qaUserId: string | null;
    diId: string | null; dgId: string | null; qaId: string | null } | undefined,
  assignments: Record<string, string>,
) {
  return {
    users: [...new Set([...Object.values(assignments), challenge?.pmId, challenge?.diUserId, challenge?.dgUserId, challenge?.qaUserId]
      .filter((id): id is string => Boolean(id)))],
    people: [...new Set([challenge?.diId, challenge?.dgId, challenge?.qaId].filter((id): id is string => Boolean(id)))],
  };
}
