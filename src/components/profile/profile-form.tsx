"use client";

import { Camera, LogOut, Lock, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ColorPicker, Field } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AccessLevel } from "@/db/schema";
import { ACCESS_META, PALETTE } from "@/lib/constants";
import { useAction } from "@/lib/use-action";
import { logoutAction, updateProfileAction } from "@/server/actions/profile";

interface ProfileUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  color: string;
  photoVersion: number;
  access: AccessLevel;
  productionRole: string | null;
}

const PHOTO_SIZE = 256;

/** Recorta al cuadrado central y reduce a 256 px (JPEG) para que la foto pese poco. */
async function resizePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function ProfileForm({ user, readOnly }: { user: ProfileUser; readOnly: boolean }) {
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    color: user.color,
  });
  /** undefined = sin cambios · null = quitar · string = nueva foto (vista previa). */
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const { pending, run } = useAction();

  const hasCurrentPhoto = user.photoVersion > 0;
  const previewUser = { id: user.id, name: `${form.firstName} ${form.lastName}`.trim() || "?", color: form.color, photoVersion: user.photoVersion };
  const dirty =
    form.firstName !== user.firstName ||
    form.lastName !== user.lastName ||
    form.email !== user.email ||
    form.color !== user.color ||
    photo !== undefined;

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return void toast.error("Elige un archivo de imagen.");
    try {
      setPhoto(await resizePhoto(file));
    } catch {
      toast.error("No se pudo leer la imagen.");
    }
  }

  return (
    <form
      className="mx-auto grid max-w-2xl gap-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (readOnly) return;
        run(() => updateProfileAction({ ...form, ...(photo !== undefined ? { photo } : {}) }), {
          success: "Perfil actualizado",
        });
      }}
    >
      <div className="flex items-center gap-4 rounded-xl border bg-card p-5">
        <div className="relative shrink-0">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Nueva foto de perfil" className="size-20 rounded-full object-cover" />
          ) : photo === null || !hasCurrentPhoto ? (
            <span
              className="flex size-20 items-center justify-center rounded-full text-2xl font-semibold text-white"
              style={{ backgroundColor: form.color }}
            >
              {(form.firstName[0] ?? "") + (form.lastName[0] ?? "")}
            </span>
          ) : (
            <UserAvatar user={previewUser} className="!size-20 !text-2xl" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{`${form.firstName} ${form.lastName}`.trim() || "Sin nombre"}</p>
          <p className="text-sm text-muted-foreground">{user.productionRole ?? "Sin rol de producción"}</p>
          {!readOnly && <div className="mt-2 flex gap-2">
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <Camera /> {hasCurrentPhoto || photo ? "Cambiar foto" : "Subir foto"}
            </Button>
            {(photo || (hasCurrentPhoto && photo !== null)) && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setPhoto(photo && hasCurrentPhoto ? undefined : null)}>
                <Trash2 /> {photo && hasCurrentPhoto ? "Descartar" : "Quitar"}
              </Button>
            )}
          </div>}
          {!readOnly && <p className="mt-1 text-[11px] text-muted-foreground">Opcional. Se recorta en cuadrado.</p>}
        </div>
      </div>

      <SectionCard title="Información personal" description={readOnly ? undefined : "Puedes editar todos tus datos excepto el rol."}>
        <fieldset disabled={readOnly} className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nombre" htmlFor="firstName">
              <Input id="firstName" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </Field>
            <Field label="Apellido" htmlFor="lastName">
              <Input id="lastName" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </Field>
          </div>
          <Field label="Email" htmlFor="email">
            <Input id="email" required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Color del avatar" hint="Se usa cuando no hay foto.">
            <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} palette={PALETTE} />
          </Field>
        </fieldset>
      </SectionCard>

      <SectionCard title="Rol" description="Solo un administrador puede cambiarlo (Configuración → Usuarios).">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Rol">
            <div className="flex h-8 items-center gap-2 rounded-lg border bg-muted/50 px-2.5 text-sm">
              <Lock className="size-3.5 text-muted-foreground" />
              {user.productionRole ?? "Sin definir"}
            </div>
          </Field>
          <Field label="Nivel de acceso">
            <div className="flex h-8 items-center gap-2 rounded-lg border bg-muted/50 px-2.5 text-sm">
              <Lock className="size-3.5 text-muted-foreground" />
              {ACCESS_META[user.access].label}
            </div>
          </Field>
        </div>
      </SectionCard>

      {!readOnly && <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            const res = await logoutAction();
            if (!res.ok) toast.info(res.error);
          }}
        >
          <LogOut /> Cerrar sesión
        </Button>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={!dirty || pending}
            onClick={() => {
              setForm({ firstName: user.firstName, lastName: user.lastName, email: user.email, color: user.color });
              setPhoto(undefined);
            }}
          >
            Descartar
          </Button>
          <Button type="submit" disabled={!dirty || pending}>
            Guardar cambios
          </Button>
        </div>
      </div>}
    </form>
  );
}
