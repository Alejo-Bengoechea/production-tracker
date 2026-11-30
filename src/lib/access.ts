import { ACCESS_LEVELS, type AccessLevel } from "@/db/schema";

export function meetsAccess(actual: AccessLevel, required: AccessLevel) {
  const actualRank = ACCESS_LEVELS.indexOf(actual);
  const requiredRank = ACCESS_LEVELS.indexOf(required);
  return actualRank >= 0 && requiredRank >= 0 && actualRank <= requiredRank;
}

export function canManageAccess(actor: AccessLevel, target: AccessLevel) {
  return actor === "superadmin" || (actor === "admin" && ACCESS_LEVELS.indexOf(target) > ACCESS_LEVELS.indexOf("admin"));
}
