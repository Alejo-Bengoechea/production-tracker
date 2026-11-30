/**
 * Datos de ejemplo realistas para una productora de recursos formativos para Amazon.
 * Las fechas se calculan respecto a hoy para que el dashboard y las alertas tengan sentido.
 * Ejecutar con `npm run db:seed` (borra los datos existentes).
 */
import { eq } from "drizzle-orm";
import { db } from "./index";
import { seedChallenges } from "./seed-challenges";
import * as s from "./schema";
import { addDaysISO, todayISO, fromISODate, nextWorkingDay } from "../lib/domain/dates";
import { STANDARD_WORKFLOW } from "../lib/domain/workflow-definition";
import { createResource } from "../server/services/resources";
import { logActivity } from "../server/services/activity";
import { setSettings, SETTINGS_DEFAULTS } from "../server/services/settings";

// PRNG determinista para que el seed sea reproducible.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261127);
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T,>(items: readonly T[]) => items[Math.floor(rand() * items.length)];

const id = () => crypto.randomUUID();
const today = todayISO();
const at = (iso: string, hour = 10) => {
  const d = fromISODate(iso);
  d.setHours(hour, between(0, 59), 0, 0);
  return d;
};
const notFuture = (d: Date) => (d.getTime() > Date.now() ? new Date(Date.now() - 60_000) : d);

async function wipe() {
  for (const table of [
    s.challenges,
    s.savedViews,
    s.activities,
    s.comments,
    s.resourceDependencies,
    s.resourceAssignments,
    s.resources,
    s.projects,
    s.programs,
    s.clients,
    s.resourceTypes,
    s.workflows,
    s.userPhotos,
    s.users,
    s.people,
    s.roles,
    s.settings,
  ]) {
    await db.delete(table);
  }
}

async function main() {
  await wipe();

  // ─── Roles ───────────────────────────────────────────────────────────────
  const role = {
    DI: { id: id(), key: "DI", name: "Diseño Instruccional", color: "#8b5cf6", sortOrder: 0, description: "Análisis, guion, storyboard y coherencia pedagógica" },
    DG: { id: id(), key: "DG", name: "Diseño Gráfico", color: "#ec4899", sortOrder: 1, description: "Diseño visual, maquetación, animación y desarrollo" },
    QA: { id: id(), key: "QA", name: "Control de Calidad", color: "#14b8a6", sortOrder: 2, description: "Revisión funcional, lingüística y de estándares (SCORM, accesibilidad)" },
  };
  await db.insert(s.roles).values(Object.values(role));

  // ─── Usuarios ────────────────────────────────────────────────────────────
  const u = (name: string, email: string, roleId: string | null, access: s.AccessLevel, color: string, capacityHours = 37.5) => {
    const [firstName, ...rest] = name.split(" ");
    return { id: id(), name, firstName, lastName: rest.join(" "), email, roleId, access, color, capacityHours };
  };
  const people = {
    marta: u("Marta Ibáñez", "marta.ibanez@learnops.local", null, "admin", "#0ea5e9", 35),
    daniel: u("Daniel Ortega", "daniel.ortega@learnops.local", role.DI.id, "manager", "#8b5cf6"),
    lucia: u("Lucía Navarro", "lucia.navarro@learnops.local", role.DI.id, "manager", "#a855f7"),
    pablo: u("Pablo Serrano", "pablo.serrano@learnops.local", role.DI.id, "manager", "#6366f1", 30),
    irene: u("Irene Castillo", "irene.castillo@learnops.local", role.DG.id, "manager", "#ec4899"),
    sergio: u("Sergio Vidal", "sergio.vidal@learnops.local", role.DG.id, "manager", "#f43f5e"),
    nerea: u("Nerea Molina", "nerea.molina@learnops.local", role.DG.id, "manager", "#f97316"),
    javier: u("Javier Romero", "javier.romero@learnops.local", role.QA.id, "manager", "#14b8a6"),
    carmen: u("Carmen Delgado", "carmen.delgado@learnops.local", role.QA.id, "manager", "#10b981", 30),
    oscar: u("Óscar Prieto", "oscar.prieto@learnops.local", null, "viewer", "#64748b", 0),
  };
  await db.insert(s.users).values(Object.values(people));
  const byRole = {
    [role.DI.id]: [people.daniel, people.lucia, people.pablo],
    [role.DG.id]: [people.irene, people.sergio, people.nerea],
    [role.QA.id]: [people.javier, people.carmen],
  };

  // ─── Personas asignables (DI/DG/QA/Cliente del Tracker de challenges) ────
  const assignable = (name: string, category: s.PeopleCategory, color: string) => ({ id: id(), name, category, color });
  await db.insert(s.people).values([
    assignable("Claudia Berghusen", "DI", "#8b5cf6"),
    assignable("Dean James", "DI", "#8b5cf6"),
    assignable("Eloísa Bielsa", "DG", "#ec4899"),
    assignable("Flor Nesnech", "DG", "#ec4899"),
    assignable("Caitlin Shubat", "QA", "#14b8a6"),
    assignable("Elisa De La Torre", "QA", "#14b8a6"),
    assignable("Renata Wildner", "client", "#f59e0b"),
    assignable("Claudia Crudele", "client", "#f59e0b"),
  ]);

  // ─── Flujos ──────────────────────────────────────────────────────────────
  const wf = {
    standard: { id: id(), name: "Estándar", isDefault: true, stages: STANDARD_WORKFLOW },
    fast: { id: id(), name: "Fast-track", isDefault: false },
    hup: { id: id(), name: "HUP", isDefault: false },
  };
  await db.insert(s.workflows).values(Object.values(wf));

  // ─── Tipos de recurso ────────────────────────────────────────────────────
  const type = (name: string, code: string, icon: string, defaultHours: number, defaultWorkflowId: string, sortOrder: number) => ({
    id: id(), name, code, icon, defaultHours, defaultWorkflowId, sortOrder,
  });
  const ty = {
    ELM: type("E-learning", "ELM", "monitor-play", 40, wf.standard.id, 0),
    VID: type("Vídeo", "VID", "video", 30, wf.standard.id, 1),
    MIC: type("Microlearning", "MIC", "zap", 12, wf.fast.id, 2),
    INF: type("Infografía", "INF", "image", 8, wf.fast.id, 3),
    EVA: type("Evaluación", "EVA", "clipboard-check", 10, wf.fast.id, 4),
    JOB: type("Job aid", "JOB", "file-text", 6, wf.fast.id, 5),
    ILT: type("Presentación ILT", "ILT", "presentation", 24, wf.standard.id, 6),
    POD: type("Podcast", "POD", "headphones", 16, wf.standard.id, 7),
    STL: type("Storyline", "STL", "monitor-play", 20, wf.hup.id, 8),
  };
  await db.insert(s.resourceTypes).values(Object.values(ty));

  // ─── Clientes, programas y proyectos ─────────────────────────────────────
  const cl = {
    AMZL: { id: id(), name: "Amazon Logistics", code: "AMZL", color: "#f59e0b", contact: "Equipo L&D Última Milla" },
    OPS: { id: id(), name: "Amazon Operations EU", code: "OPS", color: "#3b82f6", contact: "Regional Learning EU" },
    CS: { id: id(), name: "Customer Service", code: "CS", color: "#14b8a6", contact: "CS Training Iberia" },
    AWS: { id: id(), name: "AWS Training & Certification", code: "AWS", color: "#8b5cf6", contact: "T&C Localization" },
  };
  await db.insert(s.clients).values(Object.values(cl));

  const prog = (clientId: string, name: string, code: string, color: string) => ({
    id: id(), clientId, name, code, color,
  });
  const pr = {
    ONB: prog(cl.AMZL.id, "Onboarding Delivery Associates", "ONB", "#f59e0b"),
    SEG: prog(cl.AMZL.id, "Seguridad en Última Milla", "SEG", "#ef4444"),
    FCX: prog(cl.OPS.id, "Excelencia Operativa FC", "FCX", "#3b82f6"),
    LDR: prog(cl.OPS.id, "Academia de Liderazgo AM", "LDR", "#6366f1"),
    CXO: prog(cl.CS.id, "Customer Obsession", "CXO", "#14b8a6"),
    CLD: prog(cl.AWS.id, "Cloud Practitioner ES", "CLD", "#8b5cf6"),
  };
  await db.insert(s.programs).values(Object.values(pr));
  await db.insert(s.programResponsibles).values(
    Object.values(pr).flatMap((p) => [
      { id: id(), programId: p.id, side: "NTX" as const, userId: people.marta.id, sortOrder: 0 },
      { id: id(), programId: p.id, side: "AMZ" as const, name: "Contacto AMZ", sortOrder: 0 },
    ]),
  );

  const proj = (programId: string, name: string, code: string, startOffset: number, endOffset: number) => ({
    id: id(), programId, name, code, startDate: addDaysISO(today, startOffset), endDate: addDaysISO(today, endOffset),
  });
  const pj = {
    ONB1: proj(pr.ONB.id, "Onboarding 2026 · Fase 1", "P01", -70, 30),
    ONB2: proj(pr.ONB.id, "Refresh de vídeos", "P02", -20, 45),
    SEG1: proj(pr.SEG.id, "Campaña de invierno", "P01", -45, 25),
    FCX1: proj(pr.FCX.id, "Lean & 5S", "P01", -60, 20),
    FCX2: proj(pr.FCX.id, "Procesos inbound", "P02", -15, 60),
    LDR1: proj(pr.LDR.id, "Academia AM Q4", "P01", -50, 35),
    CXO1: proj(pr.CXO.id, "Comunicación empática", "P01", -40, 30),
    CLD1: proj(pr.CLD.id, "Fundamentos cloud", "P01", -55, 50),
  };
  await db.insert(s.projects).values(Object.values(pj));

  await setSettings(db, SETTINGS_DEFAULTS);

  // ─── Recursos ────────────────────────────────────────────────────────────
  type Spec = [programId: string, projectId: string | null, type: keyof typeof ty, title: string];
  const specs: Spec[] = [
    [pr.ONB.id, pj.ONB1.id, "ELM", "Bienvenida a Amazon Logistics"],
    [pr.ONB.id, pj.ONB1.id, "ELM", "Uso del dispositivo de reparto"],
    [pr.ONB.id, pj.ONB1.id, "VID", "Un día en la ruta: vídeo de inmersión"],
    [pr.ONB.id, pj.ONB1.id, "MIC", "Escaneo y confirmación de entregas"],
    [pr.ONB.id, pj.ONB1.id, "EVA", "Evaluación final de onboarding"],
    [pr.ONB.id, pj.ONB1.id, "JOB", "Checklist de inicio de jornada"],
    [pr.ONB.id, pj.ONB2.id, "VID", "Refresh: carga segura de la furgoneta"],
    [pr.ONB.id, pj.ONB2.id, "VID", "Refresh: entrega en puntos de recogida"],
    [pr.ONB.id, pj.ONB2.id, "INF", "Infografía: códigos de incidencia"],
    [pr.SEG.id, pj.SEG1.id, "ELM", "Conducción defensiva en invierno"],
    [pr.SEG.id, pj.SEG1.id, "MIC", "Prevención de resbalones y caídas"],
    [pr.SEG.id, pj.SEG1.id, "VID", "Manipulación manual de cargas"],
    [pr.SEG.id, pj.SEG1.id, "INF", "Señalización de riesgos en estación"],
    [pr.SEG.id, pj.SEG1.id, "EVA", "Test de seguridad vial"],
    [pr.SEG.id, null, "POD", "Podcast: historias de seguridad"],
    [pr.FCX.id, pj.FCX1.id, "ELM", "Introducción a Lean en el FC"],
    [pr.FCX.id, pj.FCX1.id, "ELM", "Metodología 5S paso a paso"],
    [pr.FCX.id, pj.FCX1.id, "MIC", "Gemba walk: guía rápida"],
    [pr.FCX.id, pj.FCX1.id, "JOB", "Plantilla de auditoría 5S"],
    [pr.FCX.id, pj.FCX1.id, "EVA", "Evaluación Lean básico"],
    [pr.FCX.id, pj.FCX2.id, "ELM", "Proceso de recepción (Receive)"],
    [pr.FCX.id, pj.FCX2.id, "VID", "Stow: buenas prácticas"],
    [pr.FCX.id, pj.FCX2.id, "INF", "Flujo inbound de extremo a extremo"],
    [pr.FCX.id, pj.FCX2.id, "MIC", "Gestión de discrepancias en recepción"],
    [pr.LDR.id, pj.LDR1.id, "ILT", "Taller: feedback efectivo"],
    [pr.LDR.id, pj.LDR1.id, "ILT", "Taller: gestión del rendimiento"],
    [pr.LDR.id, pj.LDR1.id, "ELM", "Liderazgo situacional para Area Managers"],
    [pr.LDR.id, pj.LDR1.id, "MIC", "Conversaciones difíciles en planta"],
    [pr.LDR.id, pj.LDR1.id, "POD", "Podcast: líderes que aprenden"],
    [pr.LDR.id, pj.LDR1.id, "EVA", "Autoevaluación de liderazgo"],
    [pr.CXO.id, pj.CXO1.id, "ELM", "Principios de Customer Obsession"],
    [pr.CXO.id, pj.CXO1.id, "ELM", "Comunicación empática con clientes"],
    [pr.CXO.id, pj.CXO1.id, "VID", "Casos reales de atención excepcional"],
    [pr.CXO.id, pj.CXO1.id, "MIC", "Desescalada de conversaciones"],
    [pr.CXO.id, pj.CXO1.id, "JOB", "Guía de respuestas tipo"],
    [pr.CXO.id, pj.CXO1.id, "EVA", "Evaluación de calidad de contacto"],
    [pr.CLD.id, pj.CLD1.id, "ELM", "Conceptos básicos de la nube"],
    [pr.CLD.id, pj.CLD1.id, "ELM", "Seguridad y cumplimiento en la nube"],
    [pr.CLD.id, pj.CLD1.id, "VID", "Tour guiado por la consola"],
    [pr.CLD.id, pj.CLD1.id, "MIC", "Modelos de precios en 5 minutos"],
    [pr.CLD.id, pj.CLD1.id, "EVA", "Simulacro de examen Cloud Practitioner"],
    [pr.CLD.id, pj.CLD1.id, "INF", "Mapa de servicios esenciales"],
    [pr.CLD.id, null, "ELM", "Arquitectura y buenas prácticas"],
    [pr.CXO.id, null, "MIC", "Atención multicanal: chat y email"],
    [pr.SEG.id, pj.SEG1.id, "JOB", "Protocolo ante accidentes"],
    [pr.FCX.id, pj.FCX2.id, "EVA", "Evaluación procesos inbound"],
    [pr.LDR.id, null, "INF", "Mapa de competencias del líder"],
  ];

  // Fase narrativa usada solo para generar fechas/estado/actividad realistas.
  type Phase = "delivered" | "progress" | "unstarted" | "inactive" | "archived";
  const phases: [Phase, number][] = [
    ["delivered", 28], ["progress", 44], ["unstarted", 14], ["inactive", 10], ["archived", 4],
  ];
  const pickPhase = (): Phase => {
    let r = rand() * 100;
    for (const [phase, weight] of phases) {
      if ((r -= weight) <= 0) return phase;
    }
    return "progress";
  };
  const stateFor: Record<Phase, s.EntityState> = {
    delivered: "archived", progress: "active", unstarted: "active", inactive: "inactive", archived: "archived",
  };
  const durations: Record<keyof typeof ty, [number, number]> = {
    ELM: [20, 45], VID: [3, 8], MIC: [3, 7], INF: [1, 3], EVA: [10, 20], JOB: [2, 5], ILT: [120, 240], POD: [12, 25], STL: [15, 35],
  };
  const tagPool = ["obligatorio", "SCORM 1.2", "xAPI", "multilingüe", "accesibilidad", "refresh", "piloto", "2026"];
  const rr: Record<string, number> = {};
  const nextFor = (roleId: string) => {
    const list = byRole[roleId];
    rr[roleId] = ((rr[roleId] ?? between(0, list.length - 1)) + 1) % list.length;
    return list[rr[roleId]].id;
  };

  const created: { id: string; code: string; phase: Phase; programId: string; type: keyof typeof ty }[] = [];

  for (const [index, [programId, projectId, typeKey, title]] of specs.entries()) {
    const phase = index < 3 ? (["progress", "progress", "delivered"] as Phase[])[index] : pickPhase();
    const t = ty[typeKey];
    const calendarSpan = Math.ceil(t.defaultHours / 5);

    let startOffset: number | null;
    let dueOffset: number | null;
    switch (phase) {
      case "delivered": startOffset = -between(calendarSpan + 10, calendarSpan + 45); dueOffset = startOffset + calendarSpan + between(0, 6); break;
      case "progress": startOffset = -between(3, Math.max(5, calendarSpan - 3)); dueOffset = startOffset + calendarSpan + between(-7, 8); break;
      case "unstarted": startOffset = between(1, 14); dueOffset = startOffset + calendarSpan + between(0, 6); break;
      case "inactive": startOffset = null; dueOffset = rand() > 0.3 ? between(35, 75) : null; break;
      case "archived": startOffset = -between(25, 40); dueOffset = -between(2, 10); break;
    }
    // Inicio y deadline siempre en día laborable; la solicitud siempre en el pasado.
    const startDate = startOffset === null ? null : nextWorkingDay(addDaysISO(today, startOffset));
    const dueDate = dueOffset === null ? null : nextWorkingDay(addDaysISO(today, dueOffset));
    const requestedAt = addDaysISO(today, Math.min(-1, (startOffset ?? -between(2, 10)) - between(3, 12)));

    const assignments: Record<string, string> = { [role.DI.id]: nextFor(role.DI.id) };
    if (phase !== "inactive" || rand() > 0.5) assignments[role.DG.id] = nextFor(role.DG.id);
    if (phase !== "inactive" && phase !== "unstarted") assignments[role.QA.id] = nextFor(role.QA.id);
    else if (rand() > 0.5) assignments[role.QA.id] = nextFor(role.QA.id);

    const [dMin, dMax] = durations[typeKey];
    const createdBy = rand() > 0.3 ? people.marta.id : pick([people.daniel.id, people.lucia.id]);
    const res = await createResource(
      db,
      {
        title,
        version: "1",
        description: `Challenge del programa ${Object.values(pr).find((p) => p.id === programId)?.name}. Objetivo: que el participante sea capaz de aplicar los contenidos en su puesto desde el primer día.`,
        typeId: t.id,
        programId,
        projectId,
        workflowId: t.defaultWorkflowId,
        state: stateFor[phase],
        priority: pick(["urgent", "high", "high", "medium", "medium", "medium", "low", "none"] as const),
        languages: pick([["es"], ["es"], ["es"], ["es"], ["en"], ["es", "en"], ["fr"]]),
        durationMinutes: between(dMin, dMax),
        estimatedHours: Math.round(t.defaultHours * (0.8 + rand() * 0.5)),
        requestedAt,
        startDate,
        dueDate,
        externalCode: phase === "delivered" || rand() > 0.6 ? `LMS-${String(10400 + index * 7)}` : null,
        tags: [...new Set([pick(tagPool), ...(rand() > 0.6 ? [pick(tagPool)] : [])])],
        assignments,
      },
      createdBy,
      { createdAt: notFuture(at(requestedAt, 9)) },
    );
    created.push({ id: res.id, code: res.code, phase, programId, type: typeKey });

    const log: Parameters<typeof logActivity>[1] = [];
    const actor = Object.values(assignments)[0] ?? people.marta.id;
    if (phase === "progress" && startDate) {
      log.push({ resourceId: res.id, entityType: "resource", entityLabel: res.code, userId: actor, action: "updated", field: "state", fromValue: "Inactivo", toValue: "Activo", createdAt: notFuture(at(startDate, 9)) });
    }
    if (phase === "delivered" && dueDate) {
      const delivered = addDaysISO(dueDate, between(-3, 3));
      const deliveredAt = delivered > today ? addDaysISO(today, -1) : delivered;
      await db.update(s.resources).set({ deliveredAt }).where(eq(s.resources.id, res.id));
      log.push({ resourceId: res.id, entityType: "resource", entityLabel: res.code, userId: actor, action: "updated", field: "state", fromValue: "Activo", toValue: "Archivado", createdAt: notFuture(at(deliveredAt, 16)) });
    }
    await db.update(s.resources).set({ updatedAt: new Date(Date.now() - between(1, 96) * 3_600_000) }).where(eq(s.resources.id, res.id));
    await logActivity(db, log);
  }

  // ─── Dependencias: la evaluación de cada programa depende de su e-learning ──
  for (const programId of Object.values(pr).map((p) => p.id)) {
    const evals = created.filter((c) => c.programId === programId && c.type === "EVA");
    const base = created.find((c) => c.programId === programId && c.type === "ELM");
    for (const e of evals) {
      if (base) await db.insert(s.resourceDependencies).values({ resourceId: e.id, dependsOnId: base.id }).onConflictDoNothing();
    }
    const job = created.find((c) => c.programId === programId && c.type === "JOB");
    if (job && base) await db.insert(s.resourceDependencies).values({ resourceId: job.id, dependsOnId: base.id }).onConflictDoNothing();
  }

  // ─── Comentarios ─────────────────────────────────────────────────────────
  const commentPool: [keyof typeof people, string][] = [
    ["marta", "El cliente pide adelantar la entrega una semana por el pico de contratación. ¿Es viable?"],
    ["daniel", "Guion validado con el SME. Paso a diseño gráfico."],
    ["irene", "Subo la primera propuesta de estilo visual con la guía de marca actualizada."],
    ["javier", "Revisión QA: 4 incidencias menores (textos alternativos y un enlace roto). Detalle en el informe."],
    ["lucia", "Feedback del cliente recibido: ajustar el tono del módulo 2 y añadir un caso práctico."],
    ["sergio", "La animación de la escena 3 tarda más de lo previsto; necesito 2 días extra."],
    ["carmen", "Comprobado en el LMS de staging: el tracking SCORM reporta correctamente."],
    ["pablo", "Pendiente de recibir el contenido técnico del SME para cerrar el guion."],
    ["nerea", "Iconografía lista y exportada en SVG para el equipo de desarrollo."],
    ["marta", "Bloqueado hasta que legal valide los textos de la evaluación."],
  ];
  const activeForComments = created.filter((c) => c.phase === "progress");
  for (const [i, c] of activeForComments.slice(0, 16).entries()) {
    const count = 1 + (i % 2);
    for (let k = 0; k < count; k++) {
      const [who, body] = commentPool[(i * 3 + k) % commentPool.length];
      const createdAt = new Date(Date.now() - between(2, 120) * 3_600_000);
      await db.insert(s.comments).values({ id: id(), resourceId: c.id, userId: people[who].id, body, createdAt });
      await logActivity(db, { resourceId: c.id, entityType: "resource", entityLabel: c.code, userId: people[who].id, action: "commented", toValue: body, createdAt });
    }
  }

  await seedChallenges(db);

  // ─── Vistas guardadas ────────────────────────────────────────────────────
  await db.insert(s.savedViews).values([
    { id: id(), userId: people.marta.id, name: "Retrasados", query: "vista=tabla&plazo=vencidos" },
    { id: id(), userId: people.marta.id, name: "Amazon Logistics", query: `vista=tabla&cliente=${cl.AMZL.id}` },
  ]);

  console.log(
    `✓ Seed completado: ${created.length} challenges, ${Object.keys(people).length} usuarios, ${Object.keys(pr).length} programas`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
