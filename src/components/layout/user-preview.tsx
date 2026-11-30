"use client";

import { Eye, FlaskConical, LogOut } from "lucide-react";
import { useState } from "react";
import { FormSelect, Field } from "@/components/shared/form-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/lib/use-action";
import { startUserPreviewAction, stopDummySessionAction, stopUserPreviewAction } from "@/server/actions/session";

export function UserPreviewSelector({ accounts }: { accounts: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const { pending, run } = useAction();
  return (
    <div className="px-2 pt-2">
      <Button variant="ghost" size="sm" className="w-full justify-start gap-2" onClick={() => { setSelected(null); setOpen(true); }}>
        <Eye /> Ver como usuario
      </Button>
      <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ver como usuario</DialogTitle>
            <DialogDescription>Consulta la aplicación con la identidad seleccionada en modo de solo lectura.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault();
            if (selected && !pending) run(() => startUserPreviewAction(selected));
          }}>
            <Field label="Usuario" htmlFor="user-preview-target">
              <FormSelect id="user-preview-target" value={selected} onChange={setSelected} options={accounts} disabled={pending} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button>
              <Button disabled={!selected || pending}>{pending ? "Abriendo…" : "Ver como usuario"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function UserPreviewBanner({ name }: { name?: string }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2">
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <Eye className="size-4 shrink-0 text-warning" />
        <span>{name ? <>Viendo como <strong>{name}</strong> · Solo lectura</> : "La cuenta simulada ya no está disponible."}</span>
      </p>
      <form action={stopUserPreviewAction}>
        <Button type="submit" size="sm" variant="outline"><LogOut /> Volver a mi sesión</Button>
      </form>
    </div>
  );
}

export function DummySessionBanner({ name, access }: { name?: string; access?: string }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-primary/30 bg-primary/10 px-4 py-2">
      <p className="flex items-center gap-2 text-sm">
        <FlaskConical className="size-4 shrink-0 text-primary" />
        <span>{name ? <>Sesión dummy activa · <strong>{name}</strong> · {access}</> : "La cuenta dummy ya no está disponible."}</span>
      </p>
      <form action={stopDummySessionAction}>
        <Button type="submit" size="sm" variant="outline"><LogOut /> Volver a mi sesión</Button>
      </form>
    </div>
  );
}
