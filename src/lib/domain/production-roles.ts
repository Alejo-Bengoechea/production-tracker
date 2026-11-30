export const TECHNICAL_ROLES = {
  DI: { person: "diId", user: "diUserId" },
  DG: { person: "dgId", user: "dgUserId" },
  QA: { person: "qaId", user: "qaUserId" },
} as const;

export type TechnicalRole = keyof typeof TECHNICAL_ROLES;

export function isTechnicalRole(role: string): role is TechnicalRole {
  return Object.hasOwn(TECHNICAL_ROLES, role);
}

const abbreviations: Record<string, string> = {
  "team manager": "TM",
  "project manager": "PM",
  "learning experience coordinator": "LEC",
  "graphic designer coordinator": "GDC",
  "disenador instruccional": "DI",
  "instructional designer": "DI",
  "disenador grafico": "DG",
  "graphic designer": "DG",
  "control de calidad": "QA",
  "quality assurance": "QA",
};

export function teamRoleLabel(name: string) {
  const key = name.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return abbreviations[key] ?? name;
}
