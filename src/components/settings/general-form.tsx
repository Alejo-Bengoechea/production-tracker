"use client";

import { useState } from "react";
import { Field } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CODE_TOKENS, previewCode } from "@/lib/domain/coding";
import { useAction } from "@/lib/use-action";
import { saveGeneralSettingsAction } from "@/server/actions/settings";
import type { AppSettings } from "@/server/services/settings";

export function GeneralSettingsForm({ settings, canEdit }: { settings: AppSettings; canEdit: boolean }) {
  const [form, setForm] = useState(settings);
  const { pending, run } = useAction();
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveGeneralSettingsAction(form), { success: "Configuración guardada" });
      }}
    >
      <SectionCard title="Organización">
        <Field label="Nombre del estudio / organización" hint="Aparece bajo el logotipo en la barra lateral.">
          <Input value={form.orgName} disabled={!canEdit} onChange={(e) => setForm({ ...form, orgName: e.target.value })} />
        </Field>
      </SectionCard>

      <SectionCard
        title="Sistema de codificación"
        description="Plantilla para generar el código de cada recurso nuevo. La secuencia es correlativa por programa."
      >
        <div className="grid gap-3">
          <Field label="Plantilla">
            <Input
              value={form.codeTemplate}
              disabled={!canEdit}
              className="font-mono"
              onChange={(e) => setForm({ ...form, codeTemplate: e.target.value.toUpperCase() })}
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {CODE_TOKENS.map((t) => (
              <button
                key={t.token}
                type="button"
                disabled={!canEdit}
                title={t.label}
                onClick={() => setForm({ ...form, codeTemplate: `${form.codeTemplate}${form.codeTemplate.endsWith("-") || !form.codeTemplate ? "" : "-"}${t.token}` })}
                className="rounded-md border bg-subtle px-2 py-1 font-mono text-[11px] hover:bg-accent disabled:opacity-60"
              >
                {t.token}
              </button>
            ))}
          </div>
          <div className="rounded-lg border bg-subtle px-3 py-2 text-sm">
            <span className="text-xs text-muted-foreground">Vista previa: </span>
            <span className="font-mono font-medium">{previewCode(form.codeTemplate)}</span>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {CODE_TOKENS.map((t) => `${t.token} = ${t.label.toLowerCase()}`).join(" · ")}. Los recursos existentes conservan su código; puedes regenerarlo desde su ficha.
            </p>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Alertas y plazos">
        <Field label="Días de antelación para «Vence pronto»" hint="Los recursos con deadline dentro de este margen aparecen en Alertas y en el dashboard.">
          <Input
            type="number"
            min={0}
            max={60}
            className="w-28"
            value={form.alertDays}
            disabled={!canEdit}
            onChange={(e) => setForm({ ...form, alertDays: Number(e.target.value) })}
          />
        </Field>
      </SectionCard>

      {canEdit && (
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={!dirty || pending} onClick={() => setForm(settings)}>
            Descartar
          </Button>
          <Button type="submit" disabled={!dirty || pending}>
            Guardar cambios
          </Button>
        </div>
      )}
    </form>
  );
}
