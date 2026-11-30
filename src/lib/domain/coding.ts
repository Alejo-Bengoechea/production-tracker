/**
 * Sistema de codificación de recursos basado en plantillas.
 * Tokens: {CLIENTE} {PROGRAMA} {PROYECTO} {TIPO} {AÑO} {SEQ}
 */

export const DEFAULT_CODE_TEMPLATE = "{PROGRAMA}-{TIPO}-{SEQ}";

export const CODE_TOKENS = [
  { token: "{CLIENTE}", label: "Código de cliente", example: "AMZL" },
  { token: "{PROGRAMA}", label: "Código de programa", example: "ONB" },
  { token: "{PROYECTO}", label: "Código de journey (o GEN)", example: "P01" },
  { token: "{TIPO}", label: "Código de tipo de challenge", example: "ELM" },
  { token: "{AÑO}", label: "Año (4 dígitos)", example: "2026" },
  { token: "{SEQ}", label: "Secuencia por programa (001)", example: "001" },
] as const;

export interface CodeContext {
  client: string;
  program: string;
  project?: string | null;
  type: string;
  year: number;
  seq: number;
}

export function renderCode(template: string, ctx: CodeContext): string {
  const tpl = template.trim() || DEFAULT_CODE_TEMPLATE;
  return tpl
    .replaceAll("{CLIENTE}", ctx.client)
    .replaceAll("{PROGRAMA}", ctx.program)
    .replaceAll("{PROYECTO}", ctx.project || "GEN")
    .replaceAll("{TIPO}", ctx.type)
    .replaceAll("{AÑO}", String(ctx.year))
    .replaceAll("{SEQ}", String(ctx.seq).padStart(3, "0"))
    .toUpperCase();
}

export function previewCode(template: string): string {
  return renderCode(template, {
    client: "AMZL",
    program: "ONB",
    project: "P01",
    type: "ELM",
    year: new Date().getFullYear(),
    seq: 1,
  });
}

/** Normaliza códigos introducidos por el usuario (programas, tipos…). */
export function normalizeCode(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 12);
}
