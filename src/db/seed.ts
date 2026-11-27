/**
 * Datos de ejemplo realistas para una productora de recursos formativos para Amazon.
 * Las fechas se calculan respecto a hoy para que el dashboard y las alertas tengan sentido.
 * Ejecutar con `npm run db:seed` (borra los datos existentes).
 */
import { asc, eq } from "drizzle-orm";
import { db } from "./index";
import * as s from "./schema";
import { addDaysISO, todayISO, fromISODate, nextWorkingDay } from "../lib/domain/dates";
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
    s.savedViews,
    s.activities,
    s.comments,
    s.resourceDependencies,
    s.resourceStages,
    s.resourceAssignments,
    s.resources,
    s.projects,
    s.programs,
    s.clients,
    s.resourceTypes,
    s.workflowStages,
    s.workflows,
    s.users,
    s.roles,
    s.statuses,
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
  const u = (name: string, email: string, roleId: string | null, access: s.AccessLevel, color: string, capacityHours = 37.5) => ({
    id: id(), name, email, roleId, access, color, capacityHours,
  });
  const people = {
    marta: u("Marta Ibáñez", "marta.ibanez@learnops.local", null, "admin", "#0ea5e9", 35),
    daniel: u("Daniel Ortega", "daniel.ortega@learnops.local", role.DI.id, "editor", "#8b5cf6"),
    lucia: u("Lucía Navarro", "lucia.navarro@learnops.local", role.DI.id, "editor", "#a855f7"),
    pablo: u("Pablo Serrano", "pablo.serrano@learnops.local", role.DI.id, "editor", "#6366f1", 30),
    irene: u("Irene Castillo", "irene.castillo@learnops.local", role.DG.id, "editor", "#ec4899"),
    sergio: u("Sergio Vidal", "sergio.vidal@learnops.local", role.DG.id, "editor", "#f43f5e"),
    nerea: u("Nerea Molina", "nerea.molina@learnops.local", role.DG.id, "editor", "#f97316"),
    javier: u("Javier Romero", "javier.romero@learnops.local", role.QA.id, "editor", "#14b8a6"),
    carmen: u("Carmen Delgado", "carmen.delgado@learnops.local", role.QA.id, "editor", "#10b981", 30),
    oscar: u("Óscar Prieto", "oscar.prieto@learnops.local", null, "viewer", "#64748b", 0),
  };
  await db.insert(s.users).values(Object.values(people));
  const byRole = {
    [role.DI.id]: [people.daniel, people.lucia, people.pablo],
    [role.DG.id]: [people.irene, people.sergio, people.nerea],
    [role.QA.id]: [people.javier, people.carmen],
  };

  // ─── Estados ─────────────────────────────────────────────────────────────
  const st = {
    backlog: { id: id(), name: "Backlog", color: "#a1a1aa", category: "backlog" as const, sortOrder: 0 },
    todo: { id: id(), name: "Por iniciar", color: "#64748b", category: "unstarted" as const, sortOrder: 1, isDefault: true },
    progress: { id: id(), name: "En producción", color: "#3b82f6", category: "started" as const, sortOrder: 2 },
    review: { id: id(), name: "Revisión interna", color: "#f59e0b", category: "review" as const, sortOrder: 3 },
    feedback: { id: id(), name: "Feedback cliente", color: "#8b5cf6", category: "review" as const, sortOrder: 4 },
    blocked: { id: id(), name: "Bloqueado", color: "#ef4444", category: "blocked" as const, sortOrder: 5 },
    done: { id: id(), name: "Entregado", color: "#22c55e", category: "completed" as const, sortOrder: 6 },
    canceled: { id: id(), name: "Cancelado", color: "#9ca3af", category: "canceled" as const, sortOrder: 7 },
  };
  await db.insert(s.statuses).values(Object.values(st));

  // ─── Flujos ──────────────────────────────────────────────────────────────
  const wf = {
    standard: { id: id(), name: "Estándar e-learning", description: "Flujo completo para módulos SCORM e ILT", isDefault: true },
    video: { id: id(), name: "Producción audiovisual", description: "Vídeos, animaciones y podcasts" },
    micro: { id: id(), name: "Microlearning ágil", description: "Piezas breves con ciclo corto" },
  };
  await db.insert(s.workflows).values(Object.values(wf));
  const stage = (workflowId: string, name: string, roleId: string, durationDays: number, color: string, sortOrder: number) => ({
    id: id(), workflowId, name, roleId, durationDays, color, sortOrder,
  });
  await db.insert(s.workflowStages).values([
    stage(wf.standard.id, "Análisis y kick-off", role.DI.id, 2, "#94a3b8", 0),
    stage(wf.standard.id, "Guion y storyboard", role.DI.id, 5, "#8b5cf6", 1),
    stage(wf.standard.id, "Diseño gráfico", role.DG.id, 4, "#ec4899", 2),
    stage(wf.standard.id, "Desarrollo / maquetación", role.DG.id, 5, "#f97316", 3),
    stage(wf.standard.id, "Revisión QA", role.QA.id, 2, "#14b8a6", 4),
    stage(wf.standard.id, "Revisión cliente", role.DI.id, 3, "#f59e0b", 5),
    stage(wf.standard.id, "Publicación y entrega", role.QA.id, 1, "#22c55e", 6),
    stage(wf.video.id, "Guion", role.DI.id, 3, "#8b5cf6", 0),
    stage(wf.video.id, "Storyboard visual", role.DG.id, 3, "#ec4899", 1),
    stage(wf.video.id, "Animación / edición", role.DG.id, 6, "#f97316", 2),
    stage(wf.video.id, "Locución y subtítulos", role.DG.id, 2, "#06b6d4", 3),
    stage(wf.video.id, "Revisión QA", role.QA.id, 2, "#14b8a6", 4),
    stage(wf.video.id, "Revisión cliente", role.DI.id, 2, "#f59e0b", 5),
    stage(wf.video.id, "Entrega", role.QA.id, 1, "#22c55e", 6),
    stage(wf.micro.id, "Guion", role.DI.id, 2, "#8b5cf6", 0),
    stage(wf.micro.id, "Diseño y maquetación", role.DG.id, 2, "#ec4899", 1),
    stage(wf.micro.id, "QA", role.QA.id, 1, "#14b8a6", 2),
    stage(wf.micro.id, "Entrega", role.QA.id, 1, "#22c55e", 3),
  ]);

  // ─── Tipos de recurso ────────────────────────────────────────────────────
  const type = (name: string, code: string, icon: string, defaultHours: number, defaultWorkflowId: string, sortOrder: number) => ({
    id: id(), name, code, icon, defaultHours, defaultWorkflowId, sortOrder,
  });
  const ty = {
    ELM: type("E-learning", "ELM", "monitor-play", 40, wf.standard.id, 0),
    VID: type("Vídeo", "VID", "video", 30, wf.video.id, 1),
    MIC: type("Microlearning", "MIC", "zap", 12, wf.micro.id, 2),
    INF: type("Infografía", "INF", "image", 8, wf.micro.id, 3),
    EVA: type("Evaluación", "EVA", "clipboard-check", 10, wf.micro.id, 4),
    JOB: type("Job aid", "JOB", "file-text", 6, wf.micro.id, 5),
    ILT: type("Presentación ILT", "ILT", "presentation", 24, wf.standard.id, 6),
    POD: type("Podcast", "POD", "headphones", 16, wf.video.id, 7),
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

  const prog = (clientId: string, name: string, code: string, color: string, description: string) => ({
    id: id(), clientId, name, code, color, description, ownerId: people.marta.id,
  });
  const pr = {
    ONB: prog(cl.AMZL.id, "Onboarding Delivery Associates", "ONB", "#f59e0b", "Itinerario de incorporación para conductores de reparto"),
    SEG: prog(cl.AMZL.id, "Seguridad en Última Milla", "SEG", "#ef4444", "Prevención de riesgos y conducción segura"),
    FCX: prog(cl.OPS.id, "Excelencia Operativa FC", "FCX", "#3b82f6", "Lean, 5S y procesos de Fulfillment Center"),
    LDR: prog(cl.OPS.id, "Academia de Liderazgo AM", "LDR", "#6366f1", "Desarrollo de Area Managers y líderes de turno"),
    CXO: prog(cl.CS.id, "Customer Obsession", "CXO", "#14b8a6", "Calidad de contacto y experiencia de cliente"),
    CLD: prog(cl.AWS.id, "Cloud Practitioner ES", "CLD", "#8b5cf6", "Localización y adaptación del itinerario de certificación"),
  };
  await db.insert(s.programs).values(Object.values(pr));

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

  type Phase = "delivered" | "progress" | "review" | "feedback" | "blocked" | "unstarted" | "backlog" | "canceled";
  const phases: [Phase, number][] = [
    ["delivered", 24], ["progress", 34], ["review", 10], ["feedback", 8],
    ["blocked", 5], ["unstarted", 11], ["backlog", 6], ["canceled", 2],
  ];
  const pickPhase = (): Phase => {
    let r = rand() * 100;
    for (const [phase, weight] of phases) {
      if ((r -= weight) <= 0) return phase;
    }
    return "progress";
  };

  const statusFor: Record<Phase, string> = {
    delivered: st.done.id, progress: st.progress.id, review: st.review.id, feedback: st.feedback.id,
    blocked: st.blocked.id, unstarted: st.todo.id, backlog: st.backlog.id, canceled: st.canceled.id,
  };
  const durations: Record<keyof typeof ty, [number, number]> = {
    ELM: [20, 45], VID: [3, 8], MIC: [3, 7], INF: [1, 3], EVA: [10, 20], JOB: [2, 5], ILT: [120, 240], POD: [12, 25],
  };
  const tagPool = ["obligatorio", "SCORM 1.2", "xAPI", "multilingüe", "accesibilidad", "refresh", "piloto", "2026"];
  const rr: Record<string, number> = {};
  const nextFor = (roleId: string) => {
    const list = byRole[roleId];
    rr[roleId] = ((rr[roleId] ?? between(0, list.length - 1)) + 1) % list.length;
    return list[rr[roleId]].id;
  };

  const workflowStageRows = await db.select().from(s.workflowStages).orderBy(asc(s.workflowStages.sortOrder));
  const created: { id: string; code: string; phase: Phase; programId: string; type: keyof typeof ty }[] = [];

  for (const [index, [programId, projectId, typeKey, title]] of specs.entries()) {
    const phase = index < 3 ? (["progress", "review", "delivered"] as Phase[])[index] : pickPhase();
    const t = ty[typeKey];
    const stagesOfWf = workflowStageRows.filter((w) => w.workflowId === t.defaultWorkflowId);
    const workDays = stagesOfWf.reduce((sum, x) => sum + x.durationDays, 0);
    const calendarSpan = Math.ceil((workDays * 7) / 5);

    let startOffset: number | null;
    let dueOffset: number | null;
    switch (phase) {
      case "delivered": startOffset = -between(calendarSpan + 10, calendarSpan + 45); dueOffset = startOffset + calendarSpan + between(0, 6); break;
      case "progress": startOffset = -between(3, Math.max(5, calendarSpan - 3)); dueOffset = startOffset + calendarSpan + between(-7, 8); break;
      case "review": startOffset = -between(calendarSpan - 4, calendarSpan + 2); dueOffset = between(-2, 7); break;
      case "feedback": startOffset = -between(calendarSpan - 3, calendarSpan + 3); dueOffset = between(-1, 6); break;
      case "blocked": startOffset = -between(6, 14); dueOffset = between(-3, 12); break;
      case "unstarted": startOffset = between(1, 14); dueOffset = startOffset + calendarSpan + between(0, 6); break;
      case "backlog": startOffset = null; dueOffset = rand() > 0.3 ? between(35, 75) : null; break;
      case "canceled": startOffset = -between(25, 40); dueOffset = -between(2, 10); break;
    }
    // Inicio y deadline siempre en día laborable; la solicitud siempre en el pasado.
    const startDate = startOffset === null ? null : nextWorkingDay(addDaysISO(today, startOffset));
    const dueDate = dueOffset === null ? null : nextWorkingDay(addDaysISO(today, dueOffset));
    const requestedAt = addDaysISO(today, Math.min(-1, (startOffset ?? -between(2, 10)) - between(3, 12)));

    const assignments: Record<string, string> = { [role.DI.id]: nextFor(role.DI.id) };
    if (phase !== "backlog" || rand() > 0.5) assignments[role.DG.id] = nextFor(role.DG.id);
    if (phase !== "backlog" && phase !== "unstarted") assignments[role.QA.id] = nextFor(role.QA.id);
    else if (rand() > 0.5) assignments[role.QA.id] = nextFor(role.QA.id);

    const [dMin, dMax] = durations[typeKey];
    const createdBy = rand() > 0.3 ? people.marta.id : pick([people.daniel.id, people.lucia.id]);
    const res = await createResource(
      db,
      {
        title,
        description: `Recurso del programa ${Object.values(pr).find((p) => p.id === programId)?.name}. Objetivo: que el participante sea capaz de aplicar los contenidos en su puesto desde el primer día.`,
        typeId: t.id,
        programId,
        projectId,
        statusId: st.todo.id,
        priority: pick(["urgent", "high", "high", "medium", "medium", "medium", "low", "none"] as const),
        language: pick(["es", "es", "es", "es", "en", "multi", "pt"]),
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

    // ─── Simulación del avance en el flujo ─────────────────────────────────
    const stages = await db
      .select({ rs: s.resourceStages, name: s.workflowStages.name })
      .from(s.resourceStages)
      .innerJoin(s.workflowStages, eq(s.resourceStages.stageId, s.workflowStages.id))
      .where(eq(s.resourceStages.resourceId, res.id))
      .orderBy(asc(s.resourceStages.sortOrder));
    const n = stages.length;
    let current: number;
    switch (phase) {
      case "delivered": current = n; break;
      case "progress": {
        const elapsed = startOffset !== null ? -startOffset : 0;
        current = Math.min(n - 3, Math.max(0, Math.floor((elapsed / calendarSpan) * n)));
        break;
      }
      case "review": current = Math.max(0, n - 3); break;
      case "feedback": current = Math.max(0, n - 2); break;
      case "blocked": current = Math.min(n - 1, between(1, 2)); break;
      case "canceled": current = between(1, 2); break;
      default: current = -1;
    }

    const log: Parameters<typeof logActivity>[1] = [];
    const actorFor = (idx: number) => stages[idx]?.rs.assigneeId ?? people.marta.id;
    if (current >= 0 && startDate) {
      log.push({ resourceId: res.id, entityType: "resource", entityLabel: res.code, userId: people.marta.id, action: "updated", field: "status", fromValue: st.todo.name, toValue: st.progress.name, createdAt: notFuture(at(startDate, 9)) });
    }
    for (const [i, { rs, name }] of stages.entries()) {
      if (i < current) {
        const doneAt = notFuture(at(rs.plannedEnd ?? today, 17));
        await db.update(s.resourceStages).set({ state: "done", startedAt: at(rs.plannedStart ?? today, 9), completedAt: doneAt }).where(eq(s.resourceStages.id, rs.id));
        log.push({ resourceId: res.id, entityType: "resource", entityLabel: res.code, userId: actorFor(i), action: "stage_completed", toValue: name, createdAt: doneAt });
      } else if (i === current && phase !== "canceled") {
        await db.update(s.resourceStages).set({ state: "in_progress", startedAt: notFuture(at(rs.plannedStart ?? today, 9)) }).where(eq(s.resourceStages.id, rs.id));
      }
    }

    const update: Partial<typeof s.resources.$inferInsert> = { statusId: statusFor[phase] };
    if (current >= 0 && current < n) update.currentStageId = stages[current].rs.stageId;
    if (current >= n) update.currentStageId = stages[n - 1].rs.stageId;
    if (phase === "delivered" && dueDate) {
      const delivered = addDaysISO(dueDate, between(-3, 3));
      update.deliveredAt = delivered > today ? addDaysISO(today, -1) : delivered;
      log.push({ resourceId: res.id, entityType: "resource", entityLabel: res.code, userId: actorFor(n - 1), action: "updated", field: "status", fromValue: st.feedback.name, toValue: st.done.name, createdAt: notFuture(at(update.deliveredAt, 16)) });
    }
    if (phase !== "progress" && phase !== "delivered" && phase !== "unstarted" && phase !== "backlog") {
      log.push({ resourceId: res.id, entityType: "resource", entityLabel: res.code, userId: people.marta.id, action: "updated", field: "status", fromValue: st.progress.name, toValue: Object.values(st).find((x) => x.id === statusFor[phase])!.name, createdAt: new Date(Date.now() - between(1, 48) * 3_600_000) });
    }
    update.updatedAt = new Date(Date.now() - between(1, 96) * 3_600_000);
    await db.update(s.resources).set(update).where(eq(s.resources.id, res.id));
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
  const active = created.filter((c) => ["progress", "review", "feedback", "blocked"].includes(c.phase));
  for (const [i, c] of active.slice(0, 16).entries()) {
    const count = 1 + (i % 2);
    for (let k = 0; k < count; k++) {
      const [who, body] = commentPool[(i * 3 + k) % commentPool.length];
      const createdAt = new Date(Date.now() - between(2, 120) * 3_600_000);
      await db.insert(s.comments).values({ id: id(), resourceId: c.id, userId: people[who].id, body, createdAt });
      await logActivity(db, { resourceId: c.id, entityType: "resource", entityLabel: c.code, userId: people[who].id, action: "commented", toValue: body, createdAt });
    }
  }

  // ─── Vistas guardadas ────────────────────────────────────────────────────
  await db.insert(s.savedViews).values([
    { id: id(), userId: people.marta.id, name: "Retrasados", query: "vista=tabla&plazo=vencidos" },
    { id: id(), userId: people.marta.id, name: "Kanban por etapa", query: "vista=kanban&agrupar=etapa" },
    { id: id(), userId: people.marta.id, name: "Amazon Logistics", query: `vista=tabla&cliente=${cl.AMZL.id}` },
  ]);

  console.log(
    `✓ Seed completado: ${created.length} recursos, ${Object.keys(people).length} usuarios, ${Object.keys(pr).length} programas`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
