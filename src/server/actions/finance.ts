"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { clients, financeOffers, financeServices, people, personRoles, programs, resources, workspaceProjects } from "@/db/schema";
import { isISODate } from "@/lib/domain/dates";
import { isClientServiceRole, isOfferCode, OFFER_CURRENCIES, OFFER_STATES, SERVICE_SIZES, SERVICE_WORKSPACES, splitOfferCode, WORKSPACE_PREFIX } from "@/lib/finance";
import { requireAccess } from "../auth";
import { DomainError, newId, transact } from "../services/core";
import { idSchema, run } from "./run";

const date = z.string().refine((value) => value === "" || isISODate(value), "Fecha no válida").transform((value) => value || null);
const optionalText = (max: number) => z.string().trim().max(max).transform((value) => value || null);

const serviceSchema = z.object({
  service: idSchema,
  collaboratorId: optionalText(100),
  workspace: z.enum(SERVICE_WORKSPACES),
  challengeId: idSchema,
  assigned: date,
  charged: date,
  size: z.union([z.enum(SERVICE_SIZES), z.literal("")]).transform((value) => value || null),
});
const newServiceSchema = serviceSchema.omit({ workspace: true, assigned: true, charged: true, size: true });

const offerSchema = z.object({
  identifier: z.string().trim().toUpperCase().max(80).refine(isOfferCode, "Selecciona un cliente, un día y un mes, e introduce hasta tres dígitos de compra."),
  challengeId: idSchema,
  price: z.string().trim().regex(/^\d{1,9}([.,]\d{1,2})?$/, "Introduce un importe positivo o cero, con hasta dos decimales."),
  currency: z.enum(OFFER_CURRENCIES),
  workspaceId: optionalText(80),
  status: z.enum(OFFER_STATES),
  comments: optionalText(4000),
});
const newOfferSchema = offerSchema.omit({ status: true });

export async function saveFinanceServiceAction(id: string | null, clientId: string, values: unknown) {
  return run(async () => {
    await requireAccess("manager");
    const client = idSchema.parse(clientId);
    const { challengeId, ...data } = id
      ? serviceSchema.extend({ newClientId: idSchema }).partial().parse(values)
      : { ...newServiceSchema.parse(values), workspace: "Pendiente" as const, newClientId: undefined };
    const { newClientId, ...fields } = data;
    const destination = newClientId ?? client;
    return transact(async (tx) => {
      const [owner] = await tx.select({ id: clients.id }).from(clients).where(eq(clients.id, destination));
      if (!owner) throw new DomainError("El cliente ya no existe.");
      const [current] = id ? await tx.select().from(financeServices)
        .where(and(eq(financeServices.id, id), eq(financeServices.clientId, client))) : [];
      if (id && !current) throw new DomainError("El servicio ya no pertenece a este cliente.");
      const service = fields.service ?? current?.service;
      if (!service) throw new DomainError("Selecciona un rol de personas asignables.");
      const [role] = await tx.select({ name: personRoles.name }).from(personRoles).where(eq(personRoles.id, service));
      if (!role || (fields.service !== undefined && isClientServiceRole(role.name))) {
        throw new DomainError("Selecciona un rol de servicio distinto de Cliente.");
      }
      const collaboratorId = fields.collaboratorId !== undefined ? fields.collaboratorId :
        service !== current?.service ? null : current?.collaboratorId;
      if (collaboratorId && (collaboratorId !== current?.collaboratorId || service !== current?.service)) {
        const [collaborator] = await tx.select({ id: people.id }).from(people)
          .where(and(eq(people.id, collaboratorId), eq(people.personRoleId, service), eq(people.active, true)));
        if (!collaborator) throw new DomainError("Selecciona una persona activa con el rol del servicio.");
      }
      let title: string | undefined;
      if (challengeId) {
        const [challenge] = await tx.select({ title: resources.title }).from(resources)
          .innerJoin(programs, eq(resources.programId, programs.id))
          .where(and(eq(resources.id, challengeId), eq(programs.clientId, destination)));
        if (!challenge) throw new DomainError("Selecciona un Challenge de este cliente.");
        title = challenge.title;
      } else if (!current || destination !== client) {
        throw new DomainError("Selecciona un Challenge de este cliente.");
      }
      if (current) await tx.update(financeServices).set({
        ...fields, clientId: destination, collaboratorId, challengeId, product: title,
      }).where(eq(financeServices.id, current.id));
      else await tx.insert(financeServices).values({ ...fields, id: newId(), clientId: destination, service,
        collaboratorId, challengeId, product: title! });
    });
  }, { paths: ["/finanzas"] });
}

export async function saveFinanceOfferAction(id: string | null, values: unknown) {
  return run(async () => {
    await requireAccess("manager");
    const { price, challengeId, ...data } = id ? offerSchema.partial().parse(values) : { ...newOfferSchema.parse(values), status: "Pendiente de enviar" as const };
    const [whole, decimals = ""] = price?.split(/[.,]/) ?? [];
    const priceCents = whole === undefined ? undefined : Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
    return transact(async (tx) => {
      let product: string | undefined;
      if (challengeId) {
        const [challenge] = await tx.select({ title: resources.title }).from(resources).where(eq(resources.id, challengeId));
        if (!challenge) throw new DomainError("Selecciona un Challenge existente.");
        product = challenge.title;
      }
      if (data.workspaceId) {
        const code = data.workspaceId.startsWith(WORKSPACE_PREFIX) ? data.workspaceId.slice(WORKSPACE_PREFIX.length) : "";
        const [project] = await tx.select().from(workspaceProjects).where(eq(workspaceProjects.code, code));
        if (!project) throw new DomainError("Selecciona un código de proyecto Workspace registrado.");
      }
      if (data.identifier) {
        const [clientCode] = splitOfferCode(data.identifier);
        const [client] = await tx.select({ id: clients.id }).from(clients).where(eq(sql`upper(${clients.code})`, clientCode));
        if (!client) throw new DomainError("Selecciona un cliente existente.");
        const [duplicate] = await tx.select({ id: financeOffers.id }).from(financeOffers)
          .where(id ? and(eq(financeOffers.identifier, data.identifier), ne(financeOffers.id, id)) : eq(financeOffers.identifier, data.identifier));
        if (duplicate) throw new DomainError("Ya existe una oferta con ese identificador.");
      }
      if (id) {
        const updated = await tx.update(financeOffers).set({ ...data, priceCents, challengeId, product }).where(eq(financeOffers.id, id)).returning({ id: financeOffers.id });
        if (!updated.length) throw new DomainError("La oferta ya no existe.");
      } else await tx.insert(financeOffers).values({ id: newId(), ...data, identifier: data.identifier!, product: product!, challengeId, priceCents: priceCents! });
    });
  }, { paths: ["/finanzas"] });
}

export async function updateServiceWorkspaceAction(ids: string[], workspace: string) {
  return run(async () => {
    await requireAccess("manager");
    const selected = [...new Set(z.array(idSchema).min(1).parse(ids))];
    const status = z.enum(SERVICE_WORKSPACES).parse(workspace);
    await transact(async (tx) => {
      for (let offset = 0; offset < selected.length; offset += 500) {
        const batch = selected.slice(offset, offset + 500);
        const updated = await tx.update(financeServices).set({ workspace: status })
          .where(inArray(financeServices.id, batch)).returning({ id: financeServices.id });
        if (updated.length !== batch.length) throw new DomainError("Algún servicio seleccionado ya no existe.");
      }
    });
  }, { paths: ["/finanzas"] });
}

export async function createWorkspaceProjectAction(value: string) {
  return run(async () => {
    await requireAccess("manager");
    const code = z.string().trim().regex(/^\d{6}$/, "Introduce un código de proyecto de seis dígitos.").parse(value);
    const inserted = await transact((tx) => tx.insert(workspaceProjects).values({ code }).onConflictDoNothing().returning());
    if (!inserted.length) throw new DomainError("Este código de proyecto ya está registrado.");
  }, { paths: ["/configuracion/proyectos-workspace", "/finanzas"] });
}

export async function deleteFinanceRecordAction(target: { id: string; kind: "service"; clientId: string } | { id: string; kind: "offer" }) {
  return run(async () => {
    await requireAccess("manager");
    const parsed = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("service"), id: idSchema, clientId: idSchema }),
      z.object({ kind: z.literal("offer"), id: idSchema }),
    ]).parse(target);
    const removed = await transact((tx) => parsed.kind === "service"
      ? tx.delete(financeServices).where(and(eq(financeServices.id, parsed.id), eq(financeServices.clientId, parsed.clientId))).returning({ id: financeServices.id })
      : tx.delete(financeOffers).where(eq(financeOffers.id, parsed.id)).returning({ id: financeOffers.id }));
    if (!removed.length) throw new DomainError("El registro ya no existe.");
  }, { paths: ["/finanzas"] });
}
