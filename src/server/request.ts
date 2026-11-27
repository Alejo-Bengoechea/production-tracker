import "server-only";
import { connection } from "next/server";
import { todayISO } from "@/lib/domain/dates";

/**
 * Marca el render como dependiente de la petición (datos en vivo) y devuelve la fecha de hoy.
 * Con Cache Components, cualquier lectura de reloj debe ocurrir después de esta llamada.
 */
export async function requestToday(): Promise<string> {
  await connection();
  return todayISO();
}
