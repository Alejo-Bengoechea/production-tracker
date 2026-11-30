import { pathToFileURL } from "node:url";
import { eq, sql } from "drizzle-orm";
import { db } from "./index";
import { clients, programs, projects, resources, resourceTypes } from "./schema";
import { CHALLENGE_VERSION_RE } from "@/lib/constants";
import { newId } from "@/server/services/core";
import { createResource } from "@/server/services/resources";

const headers = ["CLIENTE", "PROGRAMA CODE", "PROGRAMA", "CÓDIGO DE CHALLENGE POR DEFECTO",
  "JOURNEY CODE", "JOURNEY", "CHALLENGE CODE", "CHALLENGE", "TIPO", "IDIOMAS", "VERSIÓN"];
const languages = new Map(Object.entries({
  english: "en", french: "fr", german: "de", italian: "it", spanish: "es", portuguese: "pt", polish: "pl",
}));
const split = (value: string) => value.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
const key = (...parts: string[]) => JSON.stringify(parts);

async function main() {
  const [file, mode] = process.argv.slice(2);
  const reader = process.env.IMPORT_ARTIFACT_TOOL;
  if (!file || !reader || !["--dry-run", "--apply"].includes(mode)) {
    throw new Error("Uso: IMPORT_ARTIFACT_TOOL=<ruta a artifact_tool.mjs> tsx src/db/import-products.ts <archivo.xlsx> --dry-run|--apply");
  }
  const { FileBlob, SpreadsheetFile } = await import(pathToFileURL(reader).href);
  const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(file));
  const [header, ...records] = workbook.worksheets.getItem("Programas").getUsedRange(true).values as unknown[][];
  if (JSON.stringify(header) !== JSON.stringify(headers)) throw new Error("Las columnas de Programas no coinciden con el formato esperado.");

  const rows = records.flatMap((cells, index) => {
    if (cells.every((cell) => cell == null || cell === "")) return [];
    const [client, programCode, programName, defaultChallengeCode, journeyCode, journeyName,
      code, title, types, languageList, version] = cells.map((cell) => String(cell ?? "").trim());
    // El archivo guarda los códigos como texto. Rechazar formatos numéricos evita perder ceros.
    const textCodes = [0, 1, 4, 6].every((column) => typeof cells[column] === "string");
    return [{ line: index + 2, client, programCode, programName, defaultChallengeCode,
      journeyCode, journeyName, code, title, types, languageList, version, textCodes }];
  });

  const signatures = new Map<string, Set<string>>();
  const addSignature = (id: string, signature: string) => {
    const entries = signatures.get(id) ?? new Set<string>();
    entries.add(signature);
    signatures.set(id, entries);
  };
  const unassigned = (r: (typeof rows)[number]) => r.journeyCode === "-" || r.journeyName.toLowerCase() === "sin asignar";
  for (const r of rows) {
    addSignature(key("program", r.programCode), key(r.client, r.programName, r.defaultChallengeCode));
    if (!unassigned(r)) addSignature(key("journey", r.programCode, r.journeyCode), r.journeyName);
    addSignature(key("challenge", r.code), key(r.programCode, unassigned(r) ? "" : r.journeyCode,
      r.title, r.types, r.languageList, r.version, r.journeyName));
  }
  const ambiguous = (...id: string[]) => (signatures.get(key(...id))?.size ?? 0) > 1;
  const report = { programCreated: 0, journeyCreated: 0, challengeCreated: 0, existing: 0,
    withoutJourney: 0, sourceJourneyNotes: 0, createdTypes: [] as string[],
    rejected: [] as { line: number; code: string; reason: string }[] };

  try {
    await db.transaction(async (tx) => {
      const clientMap = new Map((await tx.select().from(clients)).map((item) => [item.code, item]));
      const programMap = new Map((await tx.select().from(programs)).map((item) => [item.code, item]));
      const journeyMap = new Map((await tx.select().from(projects)).map((item) => [key(item.programId, item.code), item]));
      const challengeMap = new Map((await tx.select().from(resources)).map((item) => [item.code, item]));
      const typeMap = new Map((await tx.select().from(resourceTypes)).map((item) => [item.name.toLowerCase(), item.id]));

      for (const r of rows) {
        const reject = (reason: string) => report.rejected.push({ line: r.line, code: r.code, reason });
        const client = clientMap.get(r.client);
        if (!client) { reject(`Cliente inexistente: ${r.client}`); continue; }
        if (!r.textCodes || !r.programCode || !r.programName || !r.code || !r.title) {
          reject("Código no textual o datos de identificación incompletos"); continue;
        }
        if (ambiguous("program", r.programCode)) {
          reject(`Programa ${r.programCode} con nombres o valores incompatibles`); continue;
        }
        const noJourney = unassigned(r);
        if (!noJourney && (!r.journeyCode || !r.journeyName || ambiguous("journey", r.programCode, r.journeyCode))) {
          reject(`Journey incompleto o ambiguo: ${r.journeyCode}`); continue;
        }
        if (ambiguous("challenge", r.code)) { reject("Código de Challenge con datos incompatibles"); continue; }
        const typeNames = split(r.types);
        const languageCodes = split(r.languageList).map((language) => languages.get(language));
        if (!typeNames.length || !languageCodes.length || languageCodes.some((language) => !language)
          || !CHALLENGE_VERSION_RE.test(r.version) || typeNames.some((type) => !typeMap.has(type) && type !== "scorm")) {
          reject("Tipo, idioma o versión sin correspondencia válida"); continue;
        }
        let program = programMap.get(r.programCode);
        if (program && (program.clientId !== client.id || program.name !== r.programName
          || (program.defaultChallengeCode && program.defaultChallengeCode !== r.defaultChallengeCode))) {
          reject(`El programa existente ${r.programCode} tiene datos distintos`); continue;
        }
        const existing = challengeMap.get(r.code);
        const journey = program && !noJourney ? journeyMap.get(key(program.id, r.journeyCode)) : undefined;
        if (journey && journey.name !== r.journeyName) { reject("El Journey existente tiene otro nombre"); continue; }
        if (existing) {
          if (existing.programId === program?.id && (noJourney || journey) &&
            existing.projectId === (journey?.id ?? null) && existing.title === r.title &&
            existing.version === r.version &&
            key(...existing.languages) === key(...languageCodes as string[]) &&
            key(existing.typeId, ...existing.additionalTypeIds) === key(...typeNames.map((type) => typeMap.get(type) ?? ""))) {
            report.existing++;
          } else reject("El código de Challenge ya existe con otros datos");
          continue;
        }
        if (!program) {
          const [{ lastOrder }] = await tx.select({ lastOrder: sql<number>`coalesce(max(${programs.sortOrder}), -1)` })
            .from(programs).where(eq(programs.clientId, client.id));
          [program] = await tx.insert(programs).values({ id: newId(), clientId: client.id,
            code: r.programCode, name: r.programName, defaultChallengeCode: r.defaultChallengeCode || null,
            sortOrder: lastOrder + 1 }).returning();
          programMap.set(program.code, program);
          report.programCreated++;
        } else if (!program.defaultChallengeCode && r.defaultChallengeCode) {
          [program] = await tx.update(programs).set({ defaultChallengeCode: r.defaultChallengeCode })
            .where(eq(programs.id, program.id)).returning();
          programMap.set(program.code, program);
        }
        let projectId = journey?.id ?? null;
        if (!noJourney && !journey) {
          const [created] = await tx.insert(projects).values({ id: newId(), programId: program.id,
            code: r.journeyCode, name: r.journeyName }).returning();
          projectId = created.id;
          journeyMap.set(key(program.id, created.code), created);
          report.journeyCreated++;
        }
        if (typeNames.includes("scorm") && !typeMap.has("scorm")) {
          const [{ lastOrder }] = await tx.select({ lastOrder: sql<number>`coalesce(max(${resourceTypes.sortOrder}), -1)` }).from(resourceTypes);
          const id = newId();
          await tx.insert(resourceTypes).values({ id, name: "SCORM", code: "SCORM", icon: "monitor-play", sortOrder: lastOrder + 1 });
          typeMap.set("scorm", id);
          report.createdTypes.push("SCORM");
        }
        const [typeId, ...additionalTypeIds] = [...new Set(typeNames.map((type) => typeMap.get(type)!))];
        const sourceJourney = noJourney && r.journeyName && r.journeyName.toLowerCase() !== "sin asignar";
        const created = await createResource(tx, { programId: program.id, projectId, typeId, additionalTypeIds,
          title: r.title, description: sourceJourney ? `Journey indicado en el Excel: ${r.journeyName}` : null,
          languages: languageCodes as string[], version: r.version }, null, { importedCode: r.code });
        const [stored] = await tx.select().from(resources).where(eq(resources.id, created.id));
        if (stored.code !== r.code || stored.projectId !== projectId || stored.version !== r.version ||
          key(stored.typeId, ...stored.additionalTypeIds) !== key(typeId, ...additionalTypeIds) ||
          key(...stored.languages) !== key(...languageCodes as string[])) throw new Error(`Verificación fallida en la fila ${r.line}`);
        challengeMap.set(stored.code, stored);
        report.challengeCreated++;
        if (noJourney) report.withoutJourney++;
        if (sourceJourney) report.sourceJourneyNotes++;
      }
      if (mode === "--dry-run") tx.rollback();
    });
  } catch (error) {
    if (mode !== "--dry-run" || !(error instanceof Error) || error.message !== "Rollback") throw error;
  }
  console.log(JSON.stringify({ mode, sourceRows: rows.length, ...report }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
