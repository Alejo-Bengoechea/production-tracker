"use server";

import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { userPhotos, users } from "@/db/schema";
import { getCurrentUser } from "../auth";
import { logActivity } from "../services/activity";
import { DomainError, transact } from "../services/core";
import { colorSchema, run } from "./run";

const profileSchema = z.object({
  firstName: z.string().trim().min(1, "El nombre es obligatorio").max(60),
  lastName: z.string().trim().min(1, "El apellido es obligatorio").max(80),
  email: z.string().trim().toLowerCase().email("Email no válido"),
  color: colorSchema,
  /** undefined = no tocar · null = quitar foto · data URL = nueva foto. */
  photo: z
    .string()
    .max(400_000, "La imagen es demasiado grande")
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Formato de imagen no válido")
    .nullable()
    .optional(),
});

/** Cada persona edita su propio perfil (nunca el rol ni el nivel de acceso). */
export async function updateProfileAction(values: z.input<typeof profileSchema>) {
  return run(async () => {
    const me = await getCurrentUser();
    const data = profileSchema.parse(values);
    await transact(async (tx) => {
      const [dup] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, data.email), ne(users.id, me.id)));
      if (dup) throw new DomainError("Ya existe un usuario con ese email.");

      const changes: Partial<typeof users.$inferInsert> = {
        firstName: data.firstName,
        lastName: data.lastName,
        name: `${data.firstName} ${data.lastName}`,
        email: data.email,
        color: data.color,
      };
      if (data.photo !== undefined) {
        changes.photoVersion = me.photoVersion + 1;
        if (data.photo === null) {
          await tx.delete(userPhotos).where(eq(userPhotos.userId, me.id));
        } else {
          await tx
            .insert(userPhotos)
            .values({ userId: me.id, data: data.photo })
            .onConflictDoUpdate({ target: userPhotos.userId, set: { data: data.photo } });
        }
      }
      await tx.update(users).set(changes).where(eq(users.id, me.id));
      await logActivity(tx, {
        entityType: "user",
        entityId: me.id,
        entityLabel: changes.name,
        userId: me.id,
        action: "updated",
      });
    });
  });
}

export async function logoutAction() {
  // Cierre de sesión aún no disponible: no hay autenticación real en local.
  return { ok: false as const, error: "Cerrar sesión todavía no está disponible." };
}

