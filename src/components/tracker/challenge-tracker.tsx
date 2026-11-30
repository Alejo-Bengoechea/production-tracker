"use client";

import { VacationConflict } from "@/components/shared/vacation-conflict";
import { ProductionAssigneePicker } from "@/components/resources/production-assignee-picker";
import { ProductionStatusPicker } from "@/components/resources/production-status-picker";
import { TECHNICAL_ROLES, type TechnicalRole } from "@/lib/domain/production-roles";

import { CircleAlert, CircleCheck, Clock3, GripVertical, Plus, RotateCcw, Trash2 } from "lucide-react";
import { startTransition, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FormSelect } from "@/components/shared/form-controls";
import { OptionPicker } from "@/components/resources/pickers";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CHALLENGE_PROJECTS,
  type Challenge,
  type ChallengeStatus,
  type Person,
  type User,
  type Workflow,
} from "@/db/schema";
import {
  CHALLENGE_STATUS_META,
  computeMilestones,
  getChallengeTiming,
  isoWeek,
  type MilestoneDate,
} from "@/lib/domain/challenge-pipeline";
import { WORKFLOW_OWNER_LABEL, type Owner, type WorkflowStep } from "@/lib/domain/workflow-definition";
import type { ResourceRow } from "@/server/queries/resources";
import { changeWorkflowAction } from "@/server/actions/resources";
import { formatDate } from "@/lib/domain/dates";
import {
  addChallengeToTrackerAction,
  removeChallengeFromTrackerAction,
  reorderChallengesAction,
  setMilestoneDateAction,
  updateChallengeAction,
} from "@/server/actions/challenges";
import type { ActionResult } from "@/server/actions/run";

type Row = Pick<
  Challenge,
  | "id"
  | "name"
  | "program"
  | "project"
  | "status"
  | "startDate"
  | "completedAt"
  | "overrides"
  | "releaseWeek"
  | "distributed"
  | "diId"
  | "diUserId"
  | "pmId"
  | "dgId"
  | "dgUserId"
  | "qaId"
  | "qaUserId"
> & { vacationConflicts?: string[] };
type TrackerRow = Row & { version: string; clientId: string; resourceId: string; productProgramCode: string; workflowId: string; sortOrder: number };
type PoolChallenge = { id: string; name: string; version: string; program: string; programCode: string; client: string; clientCode: string; code: string };

type ChallengeUser = Pick<User, "id" | "name" | "color" | "photoVersion" | "roleId" | "active" | "access" | "kind">;
type ChallengePerson = Pick<Person, "id" | "name" | "color" | "category" | "active">;

type OptimisticAction =
  | { type: "patch"; id: string; patch: Partial<TrackerRow> }
  | { type: "override"; id: string; key: string; date: string | null }
  | { type: "remove"; id: string }
  | { type: "reorder"; ids: string[] };

function reducer(rows: TrackerRow[], action: OptimisticAction): TrackerRow[] {
  switch (action.type) {
    case "patch":
      return rows.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r));
    case "override":
      return rows.map((r) => {
        if (r.id !== action.id) return r;
        const overrides = { ...r.overrides };
        if (action.date) overrides[action.key] = action.date;
        else delete overrides[action.key];
        return { ...r, overrides };
      });
    case "remove":
      return rows.filter((r) => r.id !== action.id);
    case "reorder": {
      const idSet = new Set(action.ids);
      const byId = new Map(rows.map((row) => [row.id, row]));
      const reordered = action.ids.map((id) => byId.get(id));
      if (reordered.some((row) => !row)) return rows;
      let index = 0;
      return rows.map((row) => idSet.has(row.id) ? reordered[index++] ?? row : row);
    }
  }
}

/** Colores reservados para distinguir visualmente quién ejecuta cada hito: AMZ (índigo) vs NTX (verde azulado). */
const OWNER_META: Record<Owner, { text: string; header: string; cell: string; dot: string; ring: string }> = {
  AMZ: { text: "text-owner-amz", header: "bg-owner-amz/12", cell: "bg-background", dot: "bg-owner-amz", ring: "ring-owner-amz/30" },
  NTX: { text: "text-warning", header: "bg-amber-50 dark:bg-warning/15", cell: "bg-amber-50 dark:bg-warning/10", dot: "bg-warning", ring: "ring-warning/30" },
};

const HEADER_STYLE = "bg-subtle text-muted-foreground";

/** Formato corto de la hoja: 16-abr. */
const short = (date: string | null) => (date ? formatDate(date, "d-MMM").replace(".", "") : "");

type CellState = "future" | "current" | "done";

/** Estado de cada hito: blanco (no alcanzado), amarillo (etapa en curso) o verde (etapa finalizada). */
function computeCellStates(dates: MilestoneDate[], today: string, status: ChallengeStatus): CellState[] {
  return dates.map((d, i): CellState => {
    if (!d.date || d.date > today) return "future";
    if (status === "done") return "done";
    const next = dates[i + 1]?.date ?? null;
    if (next && today < next) return "current";
    return "done";
  });
}

export function ChallengeTracker({
  rows: resources,
  clients,
  programs,
  workflows,
  users,
  people,
  today,
  canEdit,
  canReorder: allowReorder,
}: {
  rows: ResourceRow[];
  clients: { id: string; name: string; code: string }[];
  programs: { id: string; code: string }[];
  workflows: Workflow[];
  users: ChallengeUser[];
  people: ChallengePerson[];
  today: string;
  canEdit: boolean;
  canReorder: boolean;
}) {
  const programCodes = new Map(programs.map(({ id, code }) => [id, code]));
  const initialRows = resources.flatMap((row): TrackerRow[] => row.production ? [{
    ...row.production, resourceId: row.id, name: row.title, version: row.version, startDate: row.startDate, status: row.productionStatus,
    clientId: row.clientId, workflowId: row.workflowId, productProgramCode: programCodes.get(row.programId) ?? "",
    vacationConflicts: row.vacationConflicts,
  }] : []).sort((a, b) => a.sortOrder - b.sortOrder);
  const [rows, apply] = useOptimistic(initialRows, reducer);
  const [navigation, setNavigation] = useState<{ clientId?: string; workflowId?: string }>({});
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [details, setDetails] = useState<Row | null>(null);

  function mutate(action: OptimisticAction, call: () => Promise<ActionResult<unknown>>) {
    startTransition(async () => {
      apply(action);
      const res = await call();
      if (!res.ok) toast.error(res.error);
    });
  }

  const availableClients = clients.filter(({ id }) => rows.some((row) => row.clientId === id));
  const client = availableClients.find(({ id }) => id === navigation.clientId) ?? availableClients[0];
  const clientRows = rows.filter(({ clientId }) => clientId === client?.id);
  const availableWorkflows = workflows.filter(({ id }) => clientRows.some((row) => row.workflowId === id));
  const workflow = availableWorkflows.find(({ id }) => id === navigation.workflowId) ?? availableWorkflows[0];
  const visible = clientRows.filter(({ workflowId }) => workflowId === workflow?.id);
  const stages = workflow?.stages ?? [];
  const steps = stages.flatMap((stage) => stage.steps);
  const detailsRow = details ? (rows.find((r) => r.id === details.id) ?? null) : null;
  const canReorder = canEdit && allowReorder;
  const [dragId, setDragId] = useState<string | null>(null);

  function dropOn(targetId: string) {
    if (!dragId || dragId === targetId) return setDragId(null);
    const ids = visible.map((r) => r.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(targetId);
    setDragId(null);
    if (from === -1 || to === -1) return;
    ids.splice(from, 1);
    ids.splice(to, 0, dragId);
    mutate({ type: "reorder", ids }, () => reorderChallengesAction(ids));
  }

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-subtle px-3 py-2">
        <nav aria-label="Tablas del Tracker" className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Cliente</span>
          <OptionPicker label="Cliente del Tracker" value={client?.id ?? null} disabled={!availableClients.length}
            options={availableClients.map(({ id, name, code }) => ({ value: id, label: `${name} (${code})` }))}
            onChange={(id) => setNavigation({ clientId: id ?? undefined })} className="h-7 max-w-56 border bg-background px-2 text-xs" />
          <span className="text-xs text-muted-foreground">Flujo</span>
          <OptionPicker label="Flujo del Tracker" value={workflow?.id ?? null} disabled={!availableWorkflows.length}
            options={availableWorkflows.map(({ id, name }) => ({ value: id, label: name,
              hint: String(clientRows.filter(({ workflowId }) => workflowId === id).length),
            }))}
            onChange={(id) => setNavigation({ clientId: client?.id, workflowId: id ?? undefined })}
            className="h-7 max-w-56 border bg-background px-2 text-xs" />
          <span className="text-xs tabular-nums text-muted-foreground">{visible.length} de {rows.length}</span>
        </nav>
        {steps.length > 0 && <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1 font-medium">
            <span className={cn("size-2 rounded-full", OWNER_META.AMZ.dot)} />
            <span className={OWNER_META.AMZ.text}>Cliente</span>
          </span>
          <span className="flex items-center gap-1 font-medium">
            <span className={cn("size-2 rounded-full", OWNER_META.NTX.dot)} />
            <span className={OWNER_META.NTX.text}>Netex</span>
          </span>
          <span className="hidden h-4 w-px bg-border sm:block" />
          <Legend className="bg-success/15 ring-1 ring-success/40" label="Etapa finalizada" />
          <Legend className="bg-warning/15 ring-1 ring-warning/60" label="Etapa en curso" />
          <span className="flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-primary" /> Ajustada a mano
          </span>
        </div>}
      </div>

      {workflow && !steps.length && <p className="border-b px-3 py-2 text-xs text-muted-foreground">Este flujo aún no tiene etapas configuradas.</p>}

      {/* Hoja */}
      <div key={`${client?.id ?? ""}/${workflow?.id ?? ""}`} role="region" aria-label="Tracker de producción" tabIndex={0} className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-x-contain scrollbar-thin">
        <table aria-label={client && workflow ? `${client.name} · ${workflow.name}` : "Challenges de producción"}
          className="w-max min-w-full border-separate border-spacing-0 text-[12px]">
          <thead className="sticky top-0 z-20 bg-background">
            <tr>
              <th rowSpan={steps.length ? 2 : 1} className={cn("@min-[32rem]:sticky left-0 z-10 w-6 min-w-6 border-b border-r", HEADER_STYLE)} />
              <th rowSpan={steps.length ? 2 : 1} className={cn("@min-[32rem]:sticky left-[1.5rem] z-10 w-60 min-w-60 border-b border-r px-3 text-center text-xs font-semibold", HEADER_STYLE)}>
                Challenge
              </th>
              <th rowSpan={steps.length ? 2 : 1} className={cn("@min-[32rem]:sticky left-[16.5rem] z-10 w-28 min-w-28 border-b border-r px-2 text-center text-xs font-semibold", HEADER_STYLE)}>
                ESTADO
              </th>
              {stages.map((stage, index) => (
                <th key={index} colSpan={stage.steps.length} scope="colgroup" className="h-7 border-b border-r bg-subtle px-2 text-center text-[11px] font-semibold text-muted-foreground">
                  ETAPA {index + 1}
                </th>
              ))}
              <th rowSpan={steps.length ? 2 : 1} className="w-8 border-b bg-subtle" />
            </tr>
            {steps.length > 0 && <tr>
              {steps.map((m) => (
                <th key={m.key} className={cn("w-[88px] min-w-[88px] border-b border-r px-1 py-1 align-top text-center", OWNER_META[m.owner].header)}>
                  <span className={cn("block text-[10px] font-bold tracking-wide", OWNER_META[m.owner].text)}>{WORKFLOW_OWNER_LABEL[m.owner]}</span>
                  <span className="block text-[11px] font-medium leading-tight text-foreground/90">{m.name}</span>
                </th>
              ))}
            </tr>}
          </thead>
          <tbody>
            {visible.map((r) => (
              <ChallengeRow
                key={r.id}
                row={r}
                steps={steps}
                today={today}
                canEdit={canEdit}
                canReorder={canReorder}
                dragging={dragId === r.id}
                onDragStart={() => setDragId(r.id)}
                onDragEnd={() => setDragId(null)}
                onDrop={() => dropOn(r.id)}
                onPatch={(patch) => mutate({ type: "patch", id: r.id, patch }, () => updateChallengeAction(r.id, patch))}
                onOverride={(key, date) =>
                  mutate({ type: "override", id: r.id, key, date }, () => setMilestoneDateAction(r.id, key, date))
                }
                onDelete={() => setToDelete(r)}
                onOpenDetails={() => setDetails(r)}
              />
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={steps.length + 4} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No hay Challenges de producción que coincidan con la selección.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Quitar «{toDelete?.name}» del tracker?</AlertDialogTitle>
            <AlertDialogDescription>
              El challenge seguirá existiendo en el catálogo y podrás volver a agregarlo más adelante.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const row = toDelete!;
                setToDelete(null);
                mutate({ type: "remove", id: row.id }, () => removeChallengeFromTrackerAction(row.id));
              }}
            >
              Quitar del tracker
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      <ChallengeDetailsDialog
        row={detailsRow}
        workflows={workflows}
        onWorkflowChange={(workflowId) => {
          if (!detailsRow) return;
          mutate({ type: "patch", id: detailsRow.id, patch: { workflowId } },
            () => changeWorkflowAction(detailsRow.resourceId, workflowId));
        }}
        users={users}
        people={people}
        canEdit={canEdit}
        open={!!details}
        onPatch={(patch) => {
          if (!detailsRow) return;
          mutate(
            { type: "patch", id: detailsRow.id, patch },
            () => updateChallengeAction(detailsRow.id, patch),
          );
        }}
        onOpenChange={(o) => !o && setDetails(null)}
      />
    </div>
  );
}

function ChallengeRow({
  row,
  steps,
  today,
  canEdit,
  canReorder,
  dragging,
  onDragStart,
  onDragEnd,
  onDrop,
  onPatch,
  onOverride,
  onDelete,
  onOpenDetails,
}: {
  row: Row;
  steps: WorkflowStep[];
  today: string;
  canEdit: boolean;
  canReorder: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
  onPatch: (patch: Partial<Row>) => void;
  onOverride: (key: string, date: string | null) => void;
  onDelete: () => void;
  onOpenDetails: () => void;
}) {
  const dates = computeMilestones(steps, row.startDate, row.overrides);
  const states = computeCellStates(dates, today, row.status);
  const td = "h-9 border-b border-r p-0 align-middle";

  return (
    <tr
      className={cn("group", dragging && "opacity-40")}
      onDragOver={(e) => canReorder && e.preventDefault()}
      onDrop={(e) => {
        if (!canReorder) return;
        e.preventDefault();
        onDrop();
      }}
    >
      <td className={cn(td, "@min-[32rem]:sticky left-0 z-[1] bg-background group-hover:bg-subtle")}>
        {canReorder && (
          <div
            draggable
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            title="Arrastrar para reordenar"
            className="flex h-9 w-6 cursor-grab items-center justify-center text-muted-foreground/50 hover:text-muted-foreground active:cursor-grabbing"
          >
            <GripVertical className="size-3.5" />
          </div>
        )}
      </td>
      <td className={cn(td, "@min-[32rem]:sticky left-[1.5rem] z-[1] bg-background px-2 group-hover:bg-subtle")}>
        <button
          type="button"
          onClick={onOpenDetails}
          title="Ver toda la información del challenge"
          className={cn(
            "flex h-7 w-full items-center truncate rounded px-1 text-left text-[13px] font-medium outline-none hover:bg-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring/50",
          )}
        >
          <span className="min-w-0 flex-1 truncate">{row.name}</span>
          <VacationConflict conflicts={row.vacationConflicts} />
        </button>
      </td>
      <td className={cn(td, "@min-[32rem]:sticky left-[16.5rem] z-[1] bg-background px-1.5 group-hover:bg-subtle")}>
        <ProductionStatusPicker value={row.status} disabled={!canEdit} onChange={(status) => onPatch({ status })} />
      </td>
      {steps.map((m, i) => {
        const d = dates[i];
        const state = states[i];
        return (
          <td key={m.key} className={td}>
            {i === 0 ? (
              <StartDateCell step={m} value={row.startDate} state={state} disabled={!canEdit} onChange={(startDate) => onPatch({ startDate })} />
            ) : (
              <MilestoneCell milestone={m} prev={dates[i - 1]} value={d} state={state} disabled={!canEdit || !row.startDate} onChange={(date) => onOverride(m.key, date)} />
            )}
          </td>
        );
      })}
      <td className="border-b px-1 text-center">
        {canEdit && (
          <button type="button" aria-label={`Quitar ${row.name} del tracker`} onClick={onDelete} className="invisible rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive group-hover:visible">
            <Trash2 className="size-3.5" />
          </button>
        )}
      </td>
    </tr>
  );
}

const cellClass = (state: CellState, owner: Owner, hasDate: boolean) =>
  cn(
    "relative flex h-full min-h-9 w-full items-center justify-center px-1 tabular transition-colors",
    state === "future" && (hasDate ? "bg-background" : OWNER_META[owner].cell),
    state === "done" && "bg-success/10 text-foreground",
    state === "current" && cn("font-semibold bg-warning/10 ring-1 ring-inset ring-warning/60"),
  );

function StartDateCell({
  step,
  value,
  state,
  disabled,
  onChange,
}: {
  step: WorkflowStep;
  value: string | null;
  state: CellState;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  return (
    <div className={cellClass(state, step.owner, !!value)}>
      <input
        type="date"
        value={value ?? ""}
        disabled={disabled}
        aria-label={`Fecha inicial · ${step.name}`}
        onChange={(e) => {
          const v = e.target.value || null;
          if (v !== value) onChange(v);
        }}
        className={cn(
          "h-7 w-full min-w-0 rounded bg-transparent px-0.5 text-[11px] outline-none focus:bg-background focus:ring-2 focus:ring-ring/50",
          !value && "text-muted-foreground/70",
        )}
      />
    </div>
  );
}

function MilestoneCell({
  milestone,
  prev,
  value,
  state,
  disabled,
  onChange,
}: {
  milestone: WorkflowStep;
  prev: MilestoneDate;
  value: MilestoneDate;
  state: CellState;
  disabled: boolean;
  onChange: (date: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const content = (
    <>
      {short(value.date)}
      {value.manual && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" aria-label="Fecha ajustada a mano" />}
    </>
  );
  if (disabled || !value.date) return <div className={cellClass(state, milestone.owner, !!value.date)}>{content}</div>;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(cellClass(state, milestone.owner, true), "outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring")}>
        {content}
      </PopoverTrigger>
      <PopoverContent className="w-64" align="center">
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = String(new FormData(e.currentTarget).get("date") ?? "");
            if (v && v !== value.date) onChange(v);
            setOpen(false);
          }}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold", OWNER_META[milestone.owner].header, OWNER_META[milestone.owner].text)}>
              {WORKFLOW_OWNER_LABEL[milestone.owner]}
            </span>
            {milestone.name}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {value.manual
              ? "Fecha ajustada a mano. Los hitos siguientes se calculan desde aquí."
              : `Automática: ${short(prev.date)} + ${milestone.offset} días laborables.`}
          </p>
          <Input type="date" name="date" defaultValue={value.date ?? ""} autoFocus />
          <div className="flex gap-2">
            <Button type="submit" size="sm" className="flex-1">
              Ajustar fecha
            </Button>
            {value.manual && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                <RotateCcw /> Automática
              </Button>
            )}
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export function AddChallengeButton({ challenges }: { challenges: PoolChallenge[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><Plus /> Agregar Challenge</Button>
      <AddExistingChallengeDialog open={open} onOpenChange={setOpen} challenges={challenges} />
    </>
  );
}

function AddExistingChallengeDialog({
  open,
  onOpenChange,
  challenges,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  challenges: PoolChallenge[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState("");
  const [client, setClient] = useState<string | null>(null);
  const [program, setProgram] = useState<string | null>(null);
  const [sort, setSort] = useState("name");
  const clientOptions = new Map(challenges.map((item) => [item.clientCode, `${item.client} (${item.clientCode})`]));
  const programOptions = new Map(challenges.filter((item) => !client || item.clientCode === client)
    .map((item) => [item.programCode, `${item.program} (${item.programCode})`]));
  const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const terms = normalize(query.trim()).split(/\s+/);
  const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
  const visible = challenges.filter((item) =>
    (!client || item.clientCode === client) && (!program || item.programCode === program) &&
    terms.every((term) => normalize(`${item.name} ${item.code} ${item.program} ${item.programCode} ${item.client} ${item.clientCode}`).includes(term)),
  ).sort((a, b) => {
    if (sort === "code") return collator.compare(a.code, b.code);
    if (sort === "version") return collator.compare(b.version, a.version) || collator.compare(a.name, b.name);
    return collator.compare(a.name, b.name) || collator.compare(a.code, b.code);
  });
  const selection = visible.find((item) => item.id === selectedId);

  function changeOpen(next: boolean) {
    if (pending) return;
    if (!next) {
      setSelectedId(null);
      setQuery("");
      setClient(null);
      setProgram(null);
      setSort("name");
    }
    onOpenChange(next);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={changeOpen}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Agregar challenge existente</DialogTitle>
          <DialogDescription>
            Selecciona un challenge del catálogo que todavía no esté visible en el tracker.
          </DialogDescription>
        </DialogHeader>
        {challenges.length ? (
          <div className="grid gap-4">
            <Input autoFocus aria-label="Buscar challenges" placeholder="Buscar por nombre o código…" value={query} onChange={(event) => setQuery(event.target.value)} />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Field label="Cliente">
                <FormSelect value={client} onChange={(value) => { setClient(value); setProgram(null); }} emptyLabel="Todos" options={[...clientOptions].map(([value, label]) => ({ value, label }))} />
              </Field>
              <Field label="Programa">
                <FormSelect value={program} onChange={setProgram} emptyLabel="Todos" options={[...programOptions].map(([value, label]) => ({ value, label }))} />
              </Field>
              <Field label="Orden">
                <FormSelect value={sort} onChange={(value) => setSort(value ?? "name")} options={[
                  { value: "name", label: "Nombre (A–Z)" },
                  { value: "code", label: "Código" },
                  { value: "version", label: "Versión (mayor primero)" },
                ]} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground" aria-live="polite">{visible.length} de {challenges.length} challenges</p>
            <div role="radiogroup" aria-label="Challenges disponibles" className="max-h-[32vh] overflow-y-auto rounded-md border divide-y">
              {visible.map((item) => (
                <label key={item.id} className={cn("flex cursor-pointer items-start gap-2 px-3 py-2 hover:bg-subtle", selectedId === item.id && "bg-primary/5")}>
                  <input type="radio" name="challenge-pool" className="mt-1 accent-primary" checked={selectedId === item.id} onChange={() => setSelectedId(item.id)} />
                  <span className="min-w-0">
                    <span className="block text-sm">{item.name}</span>
                    <span className="block text-xs text-muted-foreground">{item.code} · {item.client} · {item.program} ({item.programCode}) · v{item.version}</span>
                  </span>
                </label>
              ))}
              {visible.length === 0 && <p className="p-4 text-sm text-muted-foreground">No hay resultados para estos filtros.</p>}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={pending} onClick={() => changeOpen(false)}>
                Cancelar
              </Button>
              <Button
                disabled={!selection || pending}
                onClick={async () => {
                  if (!selection) return;
                  setPending(true);
                  const result = await addChallengeToTrackerAction(selection.id);
                  setPending(false);
                  if (!result.ok) return void toast.error(result.error);
                  toast.success("Challenge agregado al tracker");
                  changeOpen(false);
                }}
              >
                <Plus /> Agregar al tracker
              </Button>
            </div>
          </div>
        ) : (
          <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
            No hay challenges disponibles en el catálogo.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cn("h-3 w-4 rounded-sm border", className)} /> {label}
    </span>
  );
}

function ChallengeDetailsDialog({
  row,
  workflows,
  onWorkflowChange,
  users,
  people,
  canEdit,
  open,
  onPatch,
  onOpenChange,
}: {
  row: TrackerRow | null;
  workflows: Workflow[];
  onWorkflowChange: (id: string) => void;
  users: ChallengeUser[];
  people: ChallengePerson[];
  canEdit: boolean;
  open: boolean;
  onPatch: (patch: Partial<Row>) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const steps = workflows.find(({ id }) => id === row?.workflowId)?.stages.flatMap((stage) => stage.steps) ?? [];
  const dates = row ? computeMilestones(steps, row.startDate, row.overrides) : [];
  const publishDate = dates.at(-1)?.date ?? null;
  const estimatedWeek = isoWeek(publishDate);
  const timing = row
    ? getChallengeTiming({
        steps,
        status: row.status,
        startDate: row.startDate,
        completedAt: row.completedAt,
        releaseWeek: row.releaseWeek,
        overrides: row.overrides,
      })
    : null;
  const assignments = ["DI", "PM", "DG", "QA"] as const satisfies readonly (TechnicalRole | "PM")[];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-2xl">
        {row && (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {row.name}
                <span className="rounded bg-subtle px-2 py-0.5 text-xs font-semibold tracking-wide">{row.productProgramCode}</span>
                <span className="text-xs text-muted-foreground">Versión {row.version}</span>
                <span className={cn("rounded px-2 py-0.5 text-xs font-bold", CHALLENGE_STATUS_META[row.status].className)}>
                  {CHALLENGE_STATUS_META[row.status].label}
                </span>
              </DialogTitle>
              <DialogDescription>
                {row.startDate
                  ? `Producción iniciada el ${formatDate(row.startDate, "d 'de' MMMM yyyy")}.`
                  : "Aún no tiene fecha de inicio."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 overflow-y-auto pr-1">
              <section className="grid gap-3 rounded-xl border bg-card p-4">
                <Field label="Status">
                  <ProductionStatusPicker
                    value={row.status}
                    disabled={!canEdit}
                    onChange={(status) => onPatch({ status })}
                  />
                </Field>
                {timing && <TimingSummary timing={timing} />}
                <div className="grid gap-2 border-t pt-3 sm:grid-cols-3">
                  <label className="flex min-h-12 items-center gap-2 rounded-md border bg-background px-3 text-xs">
                    <Checkbox
                      checked={row.distributed}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => onPatch({ distributed: !!checked })}
                    />
                    <span>
                      <span className="block text-[11px] text-muted-foreground">Distribución</span>
                      <span className="font-medium">{row.distributed ? "Distribuido" : "Pendiente"}</span>
                    </span>
                  </label>
                  <div className="flex min-h-12 items-center rounded-md border bg-background px-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Fin de producción</p>
                      <p className="font-medium tabular">{estimatedWeek ? `WK ${estimatedWeek.week}` : "—"}</p>
                    </div>
                  </div>
                  <label className="flex min-h-12 items-center justify-between gap-2 rounded-md border bg-background px-3">
                    <span className="text-[11px] text-muted-foreground">Publicación</span>
                    <span className="flex items-center gap-1 font-medium">
                      WK
                      <input
                        key={String(row.releaseWeek)}
                        type="number"
                        min={1}
                        max={53}
                        defaultValue={row.releaseWeek ?? ""}
                        disabled={!canEdit}
                        aria-label="Semana de publicación"
                        onBlur={(event) => {
                          const value = event.target.value === "" ? null : Number(event.target.value);
                          if (value !== row.releaseWeek) onPatch({ releaseWeek: value });
                        }}
                        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
                        className="h-7 w-10 bg-transparent text-foreground tabular outline-none"
                      />
                    </span>
                  </label>
                </div>
              </section>

              <section className="rounded-xl border bg-card p-4">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Clasificación</p>
                <Field label="Flujo de producción" className="mb-2">
                  <OptionPicker label="Flujo de producción" value={row.workflowId} disabled={!canEdit}
                    options={workflows.map(({ id, name }) => ({ value: id, label: name }))}
                    onChange={(id) => { if (id) onWorkflowChange(id); }} />
                </Field>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid grid-cols-[72px_1fr] items-center gap-2 rounded-md border px-2 py-1.5">
                    <span className="text-xs text-muted-foreground">Programa</span>
                    <span className="text-xs font-medium">{row.productProgramCode}</span>
                  </div>
                  <div className="grid grid-cols-[72px_1fr] items-center gap-2 rounded-md border px-2 py-1.5">
                    <span className="text-xs text-muted-foreground">Journey</span>
                    <OptionPicker
                      value={row.project}
                      options={CHALLENGE_PROJECTS[row.program].map((project) => ({ value: project, label: project }))}
                      allowEmpty="Sin journey"
                      disabled={!canEdit}
                      placeholder="Sin journey"
                      className="w-full"
                      onChange={(project) => onPatch({ project: project as Row["project"] })}
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-xl border bg-card p-4">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Equipo responsable</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {assignments.map((role) => (
                    <div key={role} className="grid grid-cols-[44px_1fr] items-center gap-2 rounded-md border px-2 py-1.5">
                      <span className="text-xs font-medium">{role}</span>
                      {role === "PM" ? <OptionPicker
                        value={row.pmId}
                        options={users.filter((user) => user.kind === "account" && (user.active || user.id === row.pmId)).map((person) => ({
                          value: person.id,
                          label: person.name,
                          icon: <UserAvatar user={person} size="sm" />,
                        }))}
                        allowEmpty="Sin asignar"
                        disabled={!canEdit}
                        placeholder="Sin asignar"
                        className="w-full"
                        onChange={(pmId) => onPatch({ pmId })}
                      /> : <ProductionAssigneePicker role={role} users={users} people={people} disabled={!canEdit}
                        userId={row[TECHNICAL_ROLES[role].user]} personId={row[TECHNICAL_ROLES[role].person]}
                        onChange={({ userId, personId }) => onPatch({ [TECHNICAL_ROLES[role].user]: userId, [TECHNICAL_ROLES[role].person]: personId })} />}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TimingSummary({ timing }: { timing: ReturnType<typeof getChallengeTiming> }) {
  if (timing.kind === "not_applicable") {
    return <p className="text-xs text-muted-foreground">El seguimiento de plazo se muestra cuando el challenge está En proceso o Finalizado.</p>;
  }
  if (timing.kind === "missing_plan") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="size-4" /> Añade una fecha de inicio y una semana objetivo para calcular el plazo.
      </p>
    );
  }
  if (timing.kind === "on_time") {
    return (
      <div className="flex items-start gap-2 text-sm text-success">
        <CircleCheck className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">A tiempo</p>
          <p className="text-xs text-muted-foreground">La producción termina dentro de la semana prevista de publicación.</p>
        </div>
      </div>
    );
  }
  if (timing.kind === "late") {
    const owner = timing.owner === "NTX" ? "Netex" : timing.owner === "AMZ" ? "Amazon" : "Netex y Amazon";
    return (
      <div className="flex items-start gap-2 text-sm text-danger">
        <CircleAlert className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">Retraso de {timing.days} {timing.days === 1 ? "día laborable" : "días laborables"}</p>
          <p className="text-xs text-muted-foreground">Origen del retraso: {owner}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 text-sm">
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />
      <div>
        <p className="font-medium">
          {timing.productionDays === null
            ? "Producción completada"
            : `${timing.productionDays} ${timing.productionDays === 1 ? "día laborable" : "días laborables"} de producción`}
        </p>
        {timing.productionDays === null && (
          <p className="text-xs text-muted-foreground">No consta la fecha de finalización.</p>
        )}
      </div>
    </div>
  );
}
