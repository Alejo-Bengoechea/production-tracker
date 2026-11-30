export const SERVICE_WORKSPACES = ["Pendiente", "Solicitado", "Cobrado", "Incidencia"] as const;
export const SERVICE_SIZES = ["S", "M", "L", "XL", "ADHOC"] as const;
export const OFFER_STATES = ["Pendiente de enviar", "Esperando aprobación", "Iniciado sin aprobación", "Aprobado", "Incidencia"] as const;
export const OFFER_CURRENCIES = ["EUR", "GBP"] as const;
export const WORKSPACE_PREFIX = "P-UK-";

export function isClientServiceRole(name: string) {
  return name.trim().toLowerCase() === "cliente";
}

export function serviceRoleLabel(name: string) {
  const key = name.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (["control de calidad", "quality assurance", "qa"].includes(key)) return "QA";
  if (["disenador instruccional", "instructional designer", "di"].includes(key)) return "DI";
  if (["disenador grafico", "graphic designer", "dg"].includes(key)) return "DG";
  return name;
}

export function splitOfferCode(code: string) {
  return /^(.*)-(\d{0,4})-(\d{0,3})$/.exec(code)?.slice(1) ?? [code, "", ""];
}

export function isOfferCode(code: string) {
  const [client, dayMonth, purchase] = splitOfferCode(code);
  if (!client || !/^\d{4}$/.test(dayMonth) || !/^\d{1,3}$/.test(purchase)) return false;
  const day = Number(dayMonth.slice(0, 2));
  const month = Number(dayMonth.slice(2));
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(2000, month, 0)).getUTCDate();
}
