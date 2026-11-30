import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { and, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db, DATABASE_URL } from "./index";
import { ACCESS_LEVELS, accountCredentials, userRoles, users } from "./schema";
import { newId } from "@/server/services/core";
import { hashPassword } from "@/server/services/credentials";

const header = ["EQUIPO", "NOMBRE", "APELLIDO", "EMAIL", "ROL", "NIVEL DE ACCESO"];
const accessSchema = z.enum(ACCESS_LEVELS);
const emailSchema = z.email().max(254);

async function main() {
  const [file, mode] = process.argv.slice(2);
  const reader = process.env.IMPORT_ARTIFACT_TOOL;
  if (!file || !reader || !["--dry-run", "--apply"].includes(mode)) {
    throw new Error("Uso: IMPORT_ARTIFACT_TOOL=<artifact_tool.mjs> tsx src/db/import-users.ts <usuarios.xlsx> --dry-run|--apply");
  }
  if (DATABASE_URL !== "file:data/learnops.db") throw new Error("La importación sustituye usuarios y solo se admite en la base local prevista.");
  const { FileBlob, SpreadsheetFile } = await import(pathToFileURL(reader).href);
  const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(file));
  const [titles, ...rows] = workbook.worksheets.getItem("Equipos").getUsedRange(true).values as unknown[][];
  if (JSON.stringify(titles) !== JSON.stringify(header)) throw new Error("Columnas inesperadas en la hoja Equipos.");

  type Person = Pick<typeof users.$inferSelect, "kind" | "firstName" | "lastName" |
    "name" | "email" | "access" | "active"> & { roleName: string | null };
  const roster = new Map<string, Person>();
  let duplicates = 0;
  let skipped = 0;
  for (const [index, row] of rows.entries()) {
    if (row.every((cell) => cell == null || String(cell).trim() === "")) continue;
    const [teamLabel, firstName, lastName, emailLabel, role, levelLabel] = row.map((cell) => String(cell ?? "").normalize("NFC").trim());
    const team = teamLabel.toUpperCase();
    const level = levelLabel.toLowerCase();
    const access = accessSchema.safeParse(level).data;
    const email = emailLabel ? emailLabel.toLowerCase() : null;
    if (!access) { skipped++; continue; } // perfiles sin acceso real (DI/DG/QA/Cliente) se gestionan como Personas asignables.
    if (!team || !firstName || !lastName || !email || team !== "NETEX" ||
      !emailSchema.safeParse(email).success) {
      throw new Error(`Fila ${index + 2}: equipo, nombre, email o nivel de acceso inválido.`);
    }
    const identity = `account:${email}`;
    const person = { kind: "account" as const, firstName, lastName, name: `${firstName} ${lastName}`, email, access, active: true, roleName: role || null };
    if (roster.has(identity)) {
      if (JSON.stringify(roster.get(identity)) !== JSON.stringify(person)) throw new Error(`Fila ${index + 2}: identidad duplicada con datos distintos.`);
      duplicates++;
    } else roster.set(identity, person);
  }
  const people = [...roster.values()];
  if (!people.some((person) => person.access === "superadmin")) {
    throw new Error("Se requiere al menos una cuenta NETEX de superadmin válida.");
  }
  const emails = people.flatMap((person) => person.email ? [person.email] : []);
  if (new Set(emails).size !== emails.length) throw new Error("Hay emails repetidos entre distintas personas.");

  const report = { accounts: 0, superadmins: 0, removed: 0, duplicates, skipped, newPasswords: 0 };
  const provisioned: { email: string; password: string }[] = [];
  let credentialFile: string | undefined;
  try {
    await db.transaction(async (tx) => {
      const previous = await tx.select().from(users).where(eq(users.kind, "account"));
      const credentials = new Set((await tx.select({ userId: accountCredentials.userId }).from(accountCredentials)).map((row) => row.userId));
      const roleIds = new Map((await tx.select().from(userRoles)).map((role) => [role.name, role.id]));
      const byEmail = new Map(previous.filter((user) => user.email).map((user) => [user.email!.toLowerCase(), user]));
      const planned = people.map((person) => ({ person, previous: byEmail.get(person.email!) }));
      const keep = planned.flatMap((item) => item.previous ? [item.previous.id] : []);
      await tx.delete(users).where(keep.length ? and(eq(users.kind, "account"), notInArray(users.id, keep)) : eq(users.kind, "account"));
      report.removed = previous.length - keep.length;

      for (const { person, previous: existing } of planned) {
        const id = existing?.id ?? newId();
        const { roleName, ...fields } = person;
        const userRoleId = roleIds.get(roleName ?? "") ?? null;
        const values = { ...fields, userRoleId };
        if (existing) await tx.update(users).set(values).where(eq(users.id, id));
        else await tx.insert(users).values({ id, ...values });
        report.accounts++;
        if (person.access === "superadmin") report.superadmins++;
        if (!credentials.has(id)) {
          const password = randomBytes(24).toString("base64url");
          await tx.insert(accountCredentials).values({ userId: id, passwordHash: hashPassword(password) });
          provisioned.push({ email: person.email!, password });
        }
      }
      report.newPasswords = provisioned.length;
      if (mode === "--dry-run") tx.rollback();
      if (provisioned.length) {
        credentialFile = `data/credenciales-netex-${Date.now()}.json`;
        writeFileSync(credentialFile, JSON.stringify(provisioned, null, 2), { flag: "wx", mode: 0o600 });
      }
    });
  } catch (error) {
    if (mode !== "--dry-run" || !(error instanceof Error) || error.message !== "Rollback") throw error;
  }
  console.log(JSON.stringify({ mode, ...report, credentialFile }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
