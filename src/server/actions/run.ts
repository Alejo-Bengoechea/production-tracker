import "server-only";
import { refresh, revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { assertWritableSession } from "../auth";
import { DomainError } from "../services/core";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Envuelve una Server Action: valida, ejecuta, refresca el router del cliente y
 * convierte los errores esperados en un resultado mostrable.
 *
 * `paths` revalida además rutas ya visitadas y cacheadas por el router (p. ej. el
 * listado de /programas tras crear un journey desde la ficha de un programa), ya
 * que `refresh()` solo actualiza la ruta actual.
 */
export async function run<T>(
  fn: () => Promise<T>,
  options: { refresh?: boolean; paths?: string[] } = {},
): Promise<ActionResult<T>> {
  try {
    await assertWritableSession();
    const data = await fn();
    if (options.refresh !== false) refresh();
    for (const path of options.paths ?? []) revalidatePath(path);
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof DomainError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? "Datos no válidos." };
    }
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("UNIQUE constraint failed")) {
      return { ok: false, error: "Ya existe un registro con ese código o email." };
    }
    console.error("[action]", error);
    return { ok: false, error: "Ha ocurrido un error inesperado. Inténtalo de nuevo." };
  }
}

// Esquemas comunes
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida")
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));

export const idSchema = z.string().min(1, "Identificador no válido");
export const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color no válido");
