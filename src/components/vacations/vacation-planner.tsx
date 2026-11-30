"use client";

import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { cn } from "cn";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { Field, FormSelect } from "@/components/shared/form-controls";
import { GANTT_DAYS, GanttGrid, GanttNavigation, GanttRow } from "@/components/shared/gantt";
import { VacationConflict } from "@/components/shared/vacation-conflict";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { VACATION_STATUSES, type VacationStatus } from "@/db/schema";
import { addDaysISO, formatDate } from "@/lib/domain/dates";
import { VACATION_STATUS_META } from "@/lib/domain/vacations";
import { defaultTimelineStart } from "@/lib/domain/workload";
import { useAction } from "@/lib/use-action";
import { deleteOwnVacationAction, deletePersonVacationAction, requestVacationAction, reviewVacationAction, savePersonVacationAction, updateOwnVacationAction } from "@/server/actions/vacations";
import type { VacationEntry } from "@/server/queries/vacations";
import { VacationBar } from "./vacation-bar";

type Participant = { id: string; name: string; role?: string };
type PersonOption = Participant & { active: boolean };
type Editor = { kind: "request" } | { kind: "person"; entry?: VacationEntry } | { kind: "own"; entry: VacationEntry };
const statusOptions = VACATION_STATUSES.map((value) => ({ value, label: VACATION_STATUS_META[value].label }));

export function VacationPlanner({ entries, today, canRequest, canManagePeople, canReview, users, userId, people }: {
  entries: VacationEntry[]; today: string; canRequest: boolean; canManagePeople: boolean; canReview: boolean; people: PersonOption[];
  users: Participant[]; userId: string;
}) {
  const [start, setStart] = useState(() => defaultTimelineStart(today));
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const { pending, run } = useAction();
  const confirmDelete = useDeleteConfirmation();
  const end = addDaysISO(start, GANTT_DAYS - 1);
  const selected = entries.find(({ id }) => id === selectedId);
  const visible = entries.filter((entry) => entry.end >= start && entry.start <= end &&
    (!statusFilter || entry.status === statusFilter));
  const groups = [
    { id: "netex", label: "Equipo de Netex", participants: users },
    { id: "person", label: "Colaboradores externos", participants: people },
  ].filter((group) => (!teamFilter || teamFilter === group.id) && group.participants.length > 0);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
        <FormSelect value={teamFilter} onChange={setTeamFilter} emptyLabel="Todas las personas" className="w-44"
          options={[{ value: "netex", label: "Netex" }, { value: "person", label: "Colaboradores externos" }]} />
        <FormSelect value={statusFilter} onChange={setStatusFilter} emptyLabel="Todos los estados" className="w-44" options={statusOptions} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {canManagePeople && <Button size="sm" variant="outline" onClick={() => setEditor({ kind: "person" })}><Plus /> Añadir vacaciones de colaborador externo</Button>}
          {canRequest && <Button size="sm" onClick={() => setEditor({ kind: "request" })}><CalendarDays /> Solicitar vacaciones</Button>}
        </div>
      </div>
      <GanttNavigation start={start} onPrevious={() => setStart(addDaysISO(start, -28))}
        onToday={() => setStart(defaultTimelineStart(today))} onNext={() => setStart(addDaysISO(start, 28))}>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
          {VACATION_STATUSES.map((status) => <span key={status} className={cn("rounded border px-2 py-0.5", VACATION_STATUS_META[status].className)}>
            {VACATION_STATUS_META[status].label}
          </span>)}
          <span className="flex items-center gap-1 text-muted-foreground"><VacationConflict conflicts={["Coincide con producción en curso"]} /> Conflicto</span>
        </div>
      </GanttNavigation>
      <GanttGrid start={start} today={today} label="Gantt de vacaciones">
        {({ clamp, x, dayWidth, weekends }) => groups.map((group) => <Fragment key={group.id}>
          <GanttRow weekends={[]} className="h-7 bg-muted" labelClassName="bg-muted" label={
            <span className="text-xs font-semibold">{group.label}</span>
          } />
          {group.participants.flatMap((participant) => {
            const periods = visible.filter((entry) => (group.id === "netex" ? entry.userId : entry.personId) === participant.id);
            const lanes: VacationEntry[][] = [[]];
            for (const entry of periods) {
              const lane = lanes.find((items) => !items.length || items.at(-1)!.end < entry.start);
              if (lane) lane.push(entry);
              else lanes.push([entry]);
            }
            return lanes.map((lane, index) => <GanttRow key={`${participant.id}-${index}`} weekends={weekends} className="h-[22px]" label={
              index === 0 && <>
                <span className="min-w-0 flex-1 truncate text-xs font-medium" title={participant.name}>{participant.name}</span>
                <span className="max-w-[55%] truncate text-[10px] text-muted-foreground" title={participant.role}>{participant.role}</span>
                <VacationConflict conflicts={periods.flatMap((entry) => entry.conflicts.map(({ label }) => label))} />
              </>
            }>
              {lane.map((entry) => <VacationBar key={entry.id} entry={entry} clamp={clamp} x={x} dayWidth={dayWidth}
                editable={canRequest && entry.userId === userId} pending={pending} onOpen={() => setSelectedId(entry.id)}
                onSave={(period) => run(() => updateOwnVacationAction(entry.id, period), { success: "Fechas actualizadas" })} />)}
            </GanttRow>);
          })}
        </Fragment>)}
      </GanttGrid>
      {selected && <Dialog open onOpenChange={(open) => { if (!open && !pending) setSelectedId(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Vacaciones de {selected.name}</DialogTitle>
            <DialogDescription>{formatDate(selected.start, "d MMM yyyy")} – {formatDate(selected.end, "d MMM yyyy")} · {VACATION_STATUS_META[selected.status].label}</DialogDescription>
          </DialogHeader>
          {selected.conflicts.length > 0 && <div className="grid gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
            <p className="font-medium">Conflictos con producción en curso</p>
            <ul className="grid max-h-48 gap-1 overflow-auto">
              {selected.conflicts.map((conflict) => <li key={conflict.id}><Link href={`/recursos/${conflict.id}`} className="hover:underline">{conflict.label}</Link></li>)}
            </ul>
          </div>}
          <DialogFooter>
            <Button variant="ghost" disabled={pending} onClick={() => setSelectedId(null)}>Cerrar</Button>
            {selected.personId && canManagePeople && <>
              <Button variant="outline" disabled={pending} onClick={() => { setSelectedId(null); setEditor({ kind: "person", entry: selected }); }}>Editar</Button>
              <Button variant="destructive" disabled={pending} onClick={() => confirmDelete("¿Eliminar estas vacaciones?", () => run(
                () => deletePersonVacationAction(selected.id), { success: "Vacaciones eliminadas", onSuccess: () => setSelectedId(null) },
              ))}>Eliminar</Button>
            </>}
            {selected.userId === userId && canRequest && <><Button variant="outline" disabled={pending} onClick={() => {
              setSelectedId(null); setEditor({ kind: "own", entry: selected });
            }}>Editar fechas</Button>
              <Button variant="destructive" disabled={pending} onClick={() => confirmDelete("¿Eliminar estas vacaciones?", () => run(
                () => deleteOwnVacationAction(selected.id), { success: "Vacaciones eliminadas", onSuccess: () => setSelectedId(null) },
              ))}>Eliminar</Button>
            </>}
            {selected.userId && canReview && <>
              {selected.status !== "rejected" && <Button variant="outline" disabled={pending} onClick={() => run(() => reviewVacationAction(selected.id, "rejected"), { success: "Solicitud rechazada" })}>Rechazar</Button>}
              {selected.status !== "approved" && <Button disabled={pending} onClick={() => run(() => reviewVacationAction(selected.id, "approved"), { success: "Solicitud aprobada" })}>Aprobar</Button>}
            </>}
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      {editor && <VacationEditor editor={editor} today={today} people={people} onClose={() => setEditor(null)} />}
    </div>
  );
}

function VacationEditor({ editor, today, people, onClose }: {
  editor: Editor; today: string; people: PersonOption[]; onClose: () => void;
}) {
  const entry = editor.kind === "request" ? undefined : editor.entry;
  const [form, setForm] = useState({
    start: entry?.start ?? today, end: entry?.end ?? today, status: entry?.status ?? ("approved" as VacationStatus),
    personId: entry?.personId ?? "",
  });
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editor.kind === "request" ? "Solicitar vacaciones" : entry ? "Editar vacaciones" : "Añadir vacaciones"}</DialogTitle>
          <DialogDescription>{editor.kind === "own" ? "Si cambias las fechas, la solicitud volverá a quedar pendiente de aprobación."
            : editor.kind === "request" ? "La solicitud quedará pendiente de aprobación." : "Registra las vacaciones de un colaborador externo."}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          run(() => editor.kind === "request" ? requestVacationAction(form)
            : editor.kind === "own" ? updateOwnVacationAction(editor.entry.id, form) : savePersonVacationAction(entry?.id ?? null, form),
          { success: editor.kind === "request" ? "Solicitud enviada" : "Vacaciones guardadas", onSuccess: onClose });
        }}>
          {editor.kind === "person" && <>
            <Field label="Colaborador externo" htmlFor="vacation-person">
              <FormSelect id="vacation-person" value={form.personId} disabled={pending} onChange={(value) => setForm({ ...form, personId: value ?? "" })}
                options={people.filter((person) => person.active || person.id === entry?.personId).map(({ id, name }) => ({ value: id, label: name }))} />
            </Field>
            <Field label="Estado" htmlFor="vacation-status">
              <FormSelect id="vacation-status" value={form.status} disabled={pending}
                options={statusOptions} onChange={(value) => setForm({ ...form, status: (value ?? "approved") as VacationStatus })} />
            </Field>
          </>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Desde" htmlFor="vacation-start"><Input id="vacation-start" type="date" required disabled={pending} value={form.start}
              onChange={(event) => setForm({ ...form, start: event.target.value })} /></Field>
            <Field label="Hasta" htmlFor="vacation-end"><Input id="vacation-end" type="date" required min={form.start} disabled={pending} value={form.end}
              onChange={(event) => setForm({ ...form, end: event.target.value })} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={pending || (editor.kind === "person" && !form.personId)}>{editor.kind === "request" ? "Enviar solicitud" : "Guardar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
