import { db, type Executor } from "@/db";
import { settings } from "@/db/schema";
import { DEFAULT_CODE_TEMPLATE } from "@/lib/domain/coding";

export const SETTINGS_DEFAULTS = {
  /** Plantilla de código de recurso. */
  codeTemplate: DEFAULT_CODE_TEMPLATE,
  /** Días de antelación para la alerta "vence pronto". */
  alertDays: 3,
  /** Nombre de la organización que aparece en la interfaz. */
  orgName: "Amazon Learning Studio",
};

export type AppSettings = typeof SETTINGS_DEFAULTS;

export async function getSettings(ex: Executor = db): Promise<AppSettings> {
  const rows = await ex.select().from(settings);
  const merged: Record<string, unknown> = { ...SETTINGS_DEFAULTS };
  for (const row of rows) merged[row.key] = row.value;
  return merged as AppSettings;
}

export async function setSettings(ex: Executor, values: Partial<AppSettings>) {
  for (const [key, value] of Object.entries(values)) {
    await ex
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
}
