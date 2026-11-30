"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Check, Plus, Search, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useId, useState } from "react";
import { cn } from "cn";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { Field, FormSelect } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, fromISODate, toISODate } from "@/lib/domain/dates";
import { isOfferCode, OFFER_CURRENCIES, OFFER_STATES, SERVICE_SIZES, SERVICE_WORKSPACES, serviceRoleLabel, splitOfferCode, WORKSPACE_PREFIX } from "@/lib/finance";
import { useAction } from "@/lib/use-action";
import { deleteFinanceRecordAction, saveFinanceOfferAction, saveFinanceServiceAction, updateServiceWorkspaceAction } from "@/server/actions/finance";

type Target = { kind: "service"; clientId: string | null } | { kind: "offer" };
type Option = { value: string; label: string };
type Collaborator = { id: string; name: string; active: boolean; personRoleId: string | null };
type Challenge = { id: string; name: string; code: string; clientId: string; clientCode: string;
  programId: string; programName: string; programCode: string };
type Column = { key: string; label: string; format?: "date" | "money" | "long"; required?: boolean; options?: Option[]; max?: number; editOnly?: boolean };
export type FinanceRow = { id: string; values: Record<string, string> };
const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const money = {
  EUR: new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }),
  GBP: new Intl.NumberFormat("es-ES", { style: "currency", currency: "GBP", currencyDisplay: "narrowSymbol" }),
};
const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const cellButton = "block min-h-7 w-full cursor-pointer rounded-sm px-3 py-1 text-left hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const directSelect = new Set(["clientId", "service", "collaboratorId", "workspace", "size", "status"]);
const workspaceColors: Record<(typeof SERVICE_WORKSPACES)[number], string> = {
  Pendiente: "bg-blue-500/10",
  Solicitado: "bg-yellow-500/15",
  Cobrado: "bg-green-500/10",
  Incidencia: "bg-red-500/10",
};
const offerColors: Record<(typeof OFFER_STATES)[number], string> = {
  "Pendiente de enviar": workspaceColors.Pendiente,
  "Esperando aprobación": workspaceColors.Solicitado,
  "Iniciado sin aprobación": "bg-purple-500/10",
  Aprobado: workspaceColors.Cobrado,
  Incidencia: workspaceColors.Incidencia,
};

export function FinanceTable({
  target,
  rows,
  canEdit,
  collaborators = [],
  roles = [],
  clients = [],
  challenges = [],
  workspaceCodes = [],
}: {
  target: Target;
  rows: FinanceRow[];
  canEdit: boolean;
  collaborators?: Collaborator[];
  roles?: Option[];
  clients?: Option[];
  challenges?: Challenge[];
  workspaceCodes?: string[];
}) {
  const service = target.kind === "service";
  const noun = service ? "servicio" : "oferta";
  const names = new Map(collaborators.map(({ id, name }) => [id, name]));
  const challengeNames = new Map(challenges.map(({ id, name, code }) => [id, `${code} · ${name}`]));
  const columns: Column[] = service ? [
    ...(target.clientId === null ? [{ key: "clientId", label: "Cliente", options: clients, required: true }] : []),
    { key: "service", label: "Servicio", options: roles, required: true },
    { key: "collaboratorId", label: "Persona asignable", options: collaborators.map(({ id, name }) => ({ value: id, label: name })) },
    { key: "workspace", label: "Workspace", options: options(SERVICE_WORKSPACES), required: true, editOnly: true },
    { key: "challengeId", label: "Producto", required: true },
    { key: "assigned", label: "Asignado", format: "date", editOnly: true },
    { key: "charged", label: "Cobrado", format: "date", editOnly: true },
    { key: "size", label: "Tamaño", options: options(SERVICE_SIZES), editOnly: true },
  ] : [
    { key: "identifier", label: "Código", required: true, options: clients },
    { key: "challengeId", label: "Producto", required: true },
    { key: "price", label: "Precio", format: "money", required: true },
    { key: "workspaceId", label: "Workspace ID", options: workspaceCodes.map((code) => ({ value: WORKSPACE_PREFIX + code, label: code })) },
    { key: "status", label: "Estado", options: options(OFFER_STATES), required: true, editOnly: true },
    { key: "comments", label: "Comentarios", format: "long", max: 4000 },
  ];
  const [query, setQuery] = useState("");
  const [filterKey, setFilterKey] = useState<string | null>(null);
  const [filterValue, setFilterValue] = useState("");
  const [sort, setSort] = useState<{ key: string; direction: 1 | -1 }>({ key: service ? "challengeId" : "identifier", direction: 1 });
  const [creating, setCreating] = useState(false);
  const [cell, setCell] = useState<{ rowId: string; key: string; destination?: string } | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [bulkWorkspace, setBulkWorkspace] = useState<string | null>(null);
  const confirmDelete = useDeleteConfirmation();
  const { pending, run } = useAction();
  const filterColumn = columns.find(({ key }) => key === filterKey);
  const sortColumn = columns.find(({ key }) => key === sort.key)!;

  function display(column: Column, values: FinanceRow["values"]) {
    const value = values[column.key];
    if (column.key === "challengeId") return challengeNames.get(value) ?? values.product;
    if (!value) return "";
    if (column.key === "collaboratorId") return names.get(value) ?? "";
    if (column.key === "service") return serviceRoleLabel(values.serviceName);
    if (column.key === "clientId") return column.options?.find((option) => option.value === value)?.label ?? "";
    if (column.format === "date") return formatDate(value, "dd/MM/yyyy");
    if (column.format === "money") return money[values.currency === "GBP" ? "GBP" : "EUR"].format(Number(value));
    return value;
  }

  const terms = normalize(query.trim()).split(/\s+/);
  const visible = rows.filter(({ values }) => {
    const searchable = normalize(columns.map((column) => `${values[column.key]} ${display(column, values)}`).join(" ") + (values.serviceName ?? ""));
    if (!terms.every((term) => searchable.includes(term))) return false;
    if (!filterColumn || !filterValue.trim()) return true;
    const value = values[filterColumn.key];
    return filterColumn.options && filterColumn.key !== "identifier" ? value === filterValue :
      normalize(`${value} ${display(filterColumn, values)}`).includes(normalize(filterValue.trim()));
  }).sort((a, b) => {
    const first = a.values[sort.key];
    const second = b.values[sort.key];
    const result = sortColumn.format === "money" ? Number(first) - Number(second)
      : sortColumn.format === "date" ? collator.compare(first, second)
      : collator.compare(display(sortColumn, a.values), display(sortColumn, b.values));
    return result * sort.direction;
  });

  const filterOptions = filterColumn?.key === "collaboratorId"
    ? [...new Set(rows.map(({ values }) => values.collaboratorId).filter(Boolean))].map((value) => ({ value, label: names.get(value) ?? "Persona asignable" }))
    : filterColumn?.key === "identifier" ? undefined : filterColumn?.options;
  const selectable = service && canEdit;
  const selected = rows.filter(({ id }) => selection.has(id));
  const selectedVisible = visible.filter(({ id }) => selection.has(id)).length;
  const allVisible = visible.length > 0 && selectedVisible === visible.length;
  function toggleSelection(ids: string[], checked: boolean) {
    setSelection((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return (
    <SectionCard title={service ? "Servicios" : "Ofertas"} bodyClassName="p-0"
      action={canEdit && <Button size="sm" onClick={() => setCreating(true)}><Plus /> {service ? "Nuevo servicio" : "Nueva oferta"}</Button>}>
      <div className="flex flex-wrap items-end gap-3 border-b px-4 py-3">
        <Field label="Buscar" htmlFor="finance-search" className="w-full sm:w-64">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="finance-search" className="pl-8" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Buscar ${service ? "servicios" : "ofertas"}…`} />
          </div>
        </Field>
        <Field label="Filtrar por" htmlFor="finance-filter-column" className="min-w-40">
          <FormSelect id="finance-filter-column" value={filterKey} onChange={(value) => { setFilterKey(value); setFilterValue(""); }}
            emptyLabel="Sin filtro" options={columns.map(({ key, label }) => ({ value: key, label }))} />
        </Field>
        {filterColumn && <Field label={filterColumn.label} htmlFor="finance-filter-value" className="min-w-40">
          {filterOptions
            ? <FormSelect id="finance-filter-value" value={filterValue || null} onChange={(value) => setFilterValue(value ?? "")} emptyLabel="Todos" options={filterOptions} />
            : <Input id="finance-filter-value" type={filterColumn.format === "date" ? "date" : "text"} value={filterValue}
                onChange={(event) => setFilterValue(event.target.value)} placeholder="Valor del filtro…" />}
        </Field>}
        {(query || filterKey) && <Button size="sm" variant="ghost" onClick={() => { setQuery(""); setFilterKey(null); setFilterValue(""); }}>Limpiar</Button>}
        <span aria-live="polite" className="ml-auto self-center text-xs text-muted-foreground">{visible.length} de {rows.length}</span>
      </div>
      {selectable && selected.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
        <span className="text-sm" aria-live="polite">Servicios seleccionados: {selected.length}</span>
        <FormSelect id="finance-bulk-workspace" value={bulkWorkspace} onChange={setBulkWorkspace} disabled={pending}
          className="w-40" size="sm" placeholder="Cambiar estado…" options={options(SERVICE_WORKSPACES)} />
        <label htmlFor="finance-bulk-workspace" className="sr-only">Nuevo estado de Workspace</label>
        <Button size="sm" disabled={pending || !bulkWorkspace} onClick={() => {
          if (bulkWorkspace) run(() => updateServiceWorkspaceAction(selected.map(({ id }) => id), bulkWorkspace), {
            success: "Estados actualizados", onSuccess: () => { setSelection(new Set()); setBulkWorkspace(null); },
          });
        }}>Aplicar</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setSelection(new Set())}>Deseleccionar</Button>
      </div>}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-subtle text-xs text-muted-foreground">
            <tr>
              {selectable && <th scope="col" className="w-9 px-3">
                <Checkbox aria-label="Seleccionar todos los servicios visibles" checked={allVisible || (selectedVisible > 0 && "indeterminate")}
                  disabled={pending || !visible.length} onCheckedChange={(checked) => toggleSelection(visible.map(({ id }) => id), checked === true)} />
              </th>}
              {columns.map((column) => {
                const active = column.key === sort.key;
                const Icon = active ? sort.direction === 1 ? ArrowUp : ArrowDown : ArrowUpDown;
                return <th key={column.key} scope="col" aria-sort={active ? sort.direction === 1 ? "ascending" : "descending" : undefined}>
                  <Button size="sm" variant="ghost" className="w-full justify-start whitespace-nowrap font-medium"
                    onClick={() => setSort({ key: column.key, direction: active && sort.direction === 1 ? -1 : 1 })}>
                    {column.label} <Icon className="size-3" />
                  </Button>
                </th>;
              })}
              {canEdit && <th scope="col"><span className="sr-only">Acciones</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y border-t">
            {visible.map((row) => (
              <tr key={row.id} className={service ? workspaceColors[row.values.workspace as keyof typeof workspaceColors] : offerColors[row.values.status as keyof typeof offerColors]}>
                {selectable && <td className="px-3">
                  <Checkbox aria-label={`Seleccionar servicio: ${row.values.product}`} checked={selection.has(row.id)}
                    disabled={pending} onCheckedChange={(checked) => toggleSelection([row.id], checked === true)} />
                </td>}
                {columns.map((column) => {
                  const value = display(column, row.values) || "—";
                  const open = cell?.rowId === row.id && cell.key === column.key;
                  const label = `Editar ${column.label}: ${value}`;
                  const save = (next: string) => {
                    if (row.values[column.key] === next) return;
                    if (column.key === "clientId") {
                      setCell({ rowId: row.id, key: "challengeId", destination: next });
                      return;
                    }
                    run(() => service ? saveFinanceServiceAction(row.id, row.values.clientId, { [column.key]: next })
                      : saveFinanceOfferAction(row.id, { [column.key]: next }));
                  };
                  return <td key={column.key} className={cn(column.format === "long" ? "min-w-44 whitespace-pre-wrap wrap-break-word" : "min-w-24",
                    column.format === "money" && "whitespace-nowrap tabular-nums", !canEdit && "px-3 py-1")}>
                    {!canEdit ? value : directSelect.has(column.key) ? <DropdownMenu modal={column.key !== "clientId"}>
                      <DropdownMenuTrigger className={cellButton} aria-label={label} disabled={pending}>{value}</DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto"
                        onCloseAutoFocus={(event) => {
                          if (column.key === "clientId" && cell?.rowId === row.id && cell.destination) event.preventDefault();
                        }}>
                        {!column.required && <DropdownMenuItem onSelect={() => save("")}>Sin asignar</DropdownMenuItem>}
                        {fieldOptions(column, row.values, collaborators)?.map((choice) =>
                          <DropdownMenuItem key={choice.value} onSelect={() => save(choice.value)}>
                            <span className="flex-1">{choice.label}</span>
                            {row.values[column.key] === choice.value && <Check className="size-4" />}
                          </DropdownMenuItem>)}
                      </DropdownMenuContent>
                    </DropdownMenu> : column.format === "date" ? <FinanceDatePicker value={row.values[column.key]} disabled={pending}
                      onChange={save} className={cellButton} label={label} displayValue={value} /> :
                    <Popover open={open} onOpenChange={(next) => setCell((previous) => next
                      ? { rowId: row.id, key: column.key } : previous?.rowId === row.id && previous.key === column.key ? null : previous)}>
                      <PopoverTrigger className={cellButton} aria-label={label} disabled={pending}>{value}</PopoverTrigger>
                      {open && <PopoverContent align="start" className={column.key === "challengeId" ? "w-[min(42rem,calc(100vw-2rem))]"
                        : column.key === "identifier" ? "w-[min(33rem,calc(100vw-2rem))]" : undefined}>
                        <FinanceCellEditor column={column} row={row} target={target} collaborators={collaborators} challenges={challenges}
                          destination={cell?.destination}
                          onClose={() => setCell((previous) => previous?.rowId === row.id && previous.key === column.key ? null : previous)} />
                      </PopoverContent>}
                    </Popover>}
                  </td>;
                })}
                {canEdit && <td className="px-2 py-1">
                  <div className="flex justify-end gap-1">
                    <Button size="icon-xs" variant="ghost" disabled={pending} className="text-destructive" aria-label={`Eliminar ${noun}: ${row.values.product}`}
                      onClick={() => confirmDelete(`¿Eliminar ${service ? "el servicio" : "la oferta"} de «${row.values.product}»?`,
                        () => run(() => deleteFinanceRecordAction(service ? { kind: "service", id: row.id, clientId: row.values.clientId } : { kind: "offer", id: row.id }), { success: "Registro eliminado" }))}><Trash2 /></Button>
                  </div>
                </td>}
              </tr>
            ))}
            {visible.length === 0 && <tr><td colSpan={columns.length + Number(canEdit) + Number(selectable)} className="px-4 py-10 text-center text-muted-foreground">
              {rows.length ? "Ningún registro coincide con la búsqueda y el filtro." : service ? "Todavía no hay servicios para este cliente." : "Todavía no hay ofertas."}
            </td></tr>}
          </tbody>
        </table>
      </div>
      {creating && <FinanceEditor target={target} columns={columns} collaborators={collaborators} challenges={challenges} onClose={() => setCreating(false)} />}
    </SectionCard>
  );
}

function FinanceEditor({ target, columns, collaborators, challenges, onClose }: {
  target: Target; columns: Column[]; collaborators: Collaborator[]; challenges: Challenge[]; onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>((): Record<string, string> =>
    target.kind === "offer" ? { currency: "EUR" } : {});
  const { pending, run } = useAction();
  const service = target.kind === "service";
  const fields = columns.filter((column) => !column.editOnly);
  const missingRequired = fields.some((column) => column.required && !values[column.key]?.trim())
    || (!service && !isOfferCode(values.identifier ?? ""));

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{service ? "Nuevo servicio" : "Nueva oferta"}</DialogTitle>
          <DialogDescription>{service ? "Datos del servicio para el cliente seleccionado." : "Datos y seguimiento de la oferta."}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          if (missingRequired) return;
          run(() => target.kind === "service"
            ? saveFinanceServiceAction(null, target.clientId ?? values.clientId, { collaboratorId: "", ...values })
            : saveFinanceOfferAction(null, { workspaceId: "", comments: "", ...values }),
          { success: "Registro creado", onSuccess: onClose });
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((column) => <FinanceField key={column.key} column={column} values={values}
              challenges={challenges} clientId={target.kind === "service" ? target.clientId ?? values.clientId ?? "" : undefined}
              collaborators={collaborators} pending={pending} onCurrencyChange={(currency) => setValues((current) => ({ ...current, currency }))}
              onChange={(next) => setValues((current) => ({
                ...current, [column.key]: next, ...(column.key === "service" ? { collaboratorId: "" } : {}),
                ...(column.key === "clientId" ? { challengeId: "" } : {}),
              }))} />)}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={pending || missingRequired}>{pending ? "Guardando…" : "Guardar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FinanceCellEditor({ column, row, target, collaborators, challenges, destination, onClose }: {
  column: Column; row: FinanceRow; target: Target; collaborators: Collaborator[]; challenges: Challenge[]; destination?: string; onClose: () => void;
}) {
  const [values, setValues] = useState(() => destination ? { ...row.values, challengeId: "" } : row.values);
  const { pending, run } = useAction();
  const key = column.key;
  const destinationClient = key === "challengeId" && target.kind === "service"
    ? challenges.find(({ id }) => id === values.challengeId)?.clientId : undefined;
  const moving = Boolean(destinationClient && destinationClient !== row.values.clientId);
  const currencyChanged = key === "price" && values.currency !== row.values.currency;
  const invalid = (column.required && !values[key]?.trim()) || (moving && !values.challengeId)
    || (key === "identifier" && !isOfferCode(values.identifier));
  return (
    <form className="grid gap-2" onSubmit={(event) => {
      event.preventDefault();
      if (pending || invalid) return;
      if (!moving && !currencyChanged && values[key] === row.values[key]) return onClose();
      const changes = moving ? { newClientId: destinationClient, challengeId: values.challengeId }
        : key === "price" ? { price: values.price, currency: values.currency } : { [key]: values[key] };
      run(() => target.kind === "service"
        ? saveFinanceServiceAction(row.id, row.values.clientId, changes)
        : saveFinanceOfferAction(row.id, changes), { onSuccess: onClose });
    }}>
      {destination && <p className="text-sm font-medium">Selecciona un Challenge para el nuevo cliente.</p>}
      <FinanceField column={column} values={values} clientId={destination ?? (target.kind === "service" ? target.clientId ?? undefined : undefined)}
        initialClientId={target.kind === "service" ? row.values.clientId : undefined} collaborators={collaborators}
        challenges={challenges} pending={pending} onCurrencyChange={(currency) => setValues((current) => ({ ...current, currency }))}
        onChange={(value) => setValues((current) => ({
          ...current, [key]: value,
        }))} />
      {moving && !destination && <p className="text-xs text-muted-foreground">Al guardar, el servicio pasará al cliente del Challenge seleccionado.</p>}
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={onClose}>Cancelar</Button>
        <Button type="submit" size="sm" disabled={pending || invalid}>Guardar</Button>
      </div>
    </form>
  );
}

function fieldOptions(column: Column, values: FinanceRow["values"], collaborators: Collaborator[]) {
  return column.key === "collaboratorId"
    ? collaborators.filter((person) => person.id === values.collaboratorId || (person.active && person.personRoleId === values.service))
      .map((person) => ({ value: person.id, label: person.name }))
    : column.options;
}

function FinanceField({ column, values, clientId, initialClientId, collaborators, challenges, pending, onChange, onCurrencyChange }: {
  column: Column; values: FinanceRow["values"]; clientId?: string; initialClientId?: string; collaborators: Collaborator[];
  challenges: Challenge[]; pending: boolean; onChange: (value: string) => void; onCurrencyChange?: (value: string) => void;
}) {
  const id = useId();
  const value = values[column.key] ?? "";
  const isCollaborator = column.key === "collaboratorId";
  const isChallenge = column.key === "challengeId";
  const choices = fieldOptions(column, values, collaborators);

  if (column.key === "identifier") {
    const [client, dayMonth, purchase] = splitOfferCode(value);
    return <fieldset className="grid gap-2 min-[410px]:grid-cols-[1.4fr_1fr_1fr] sm:col-span-2">
      <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Código</legend>
      <Field label="Código del cliente" htmlFor={id}>
        <FormSelect id={id} options={choices ?? []} value={choices?.some(({ value }) => value === client) ? client : null}
          disabled={pending} onChange={(next) => onChange(`${next ?? ""}-${dayMonth}-${purchase}`)} />
      </Field>
      <Field label="Día y mes" htmlFor={`${id}-date`}>
        <FinanceDatePicker id={`${id}-date`} value={dayMonth} disabled={pending} dayMonth
          onChange={(next) => onChange(`${client}-${next}-${purchase}`)} />
      </Field>
      <Field label="Número de compra" htmlFor={`${id}-purchase`}>
        <Input id={`${id}-purchase`} required inputMode="numeric" placeholder="001" maxLength={3}
          value={purchase} disabled={pending} onChange={(event) => onChange(`${client}-${dayMonth}-${event.target.value.replace(/\D/g, "")}`)} />
      </Field>
    </fieldset>;
  }
  if (column.key === "workspaceId") return <Field label={column.label} htmlFor={id}>
    <div className="flex items-center gap-2">
      <span className="shrink-0 font-mono text-sm text-muted-foreground">{WORKSPACE_PREFIX}</span>
      <FormSelect id={id} value={value}
        options={value && !choices?.some((choice) => choice.value === value)
          ? [{ value, label: `${value} (anterior)` }, ...(choices ?? [])] : choices ?? []}
        disabled={pending} emptyLabel="Sin asignar" onChange={(next) => onChange(next ?? "")} />
    </div>
  </Field>;
  if (column.format === "money") return <div className="grid grid-cols-[1fr_6.5rem] gap-2 sm:col-span-2">
    <Field label="Precio" htmlFor={id}>
      <Input id={id} required inputMode="decimal" placeholder="0,00" value={value} disabled={pending} onChange={(event) => onChange(event.target.value)} />
    </Field>
    <Field label="Moneda" htmlFor={`${id}-currency`}>
      <FormSelect id={`${id}-currency`} value={values.currency} disabled={pending} onChange={(next) => next && onCurrencyChange?.(next)}
        options={OFFER_CURRENCIES.map((code) => ({ value: code, label: code === "EUR" ? "EUR (€)" : "GBP (£)" }))} />
    </Field>
  </div>;
  return <Field label={column.label} htmlFor={id}
    className={isChallenge || column.format === "long" ? "sm:col-span-2" : undefined}>
    {isChallenge ? <ChallengePicker key={clientId ?? "all"} id={id} clientId={clientId} initialClientId={initialClientId}
      value={value} challenges={challenges} pending={pending} onChange={onChange} />
      : choices ? <FormSelect id={id} value={value || null} onChange={(next) => onChange(next ?? "")} options={choices}
        disabled={pending || (isCollaborator && !values.service)} emptyLabel={column.required ? undefined : "Sin asignar"} />
      : column.format === "long" ? <Textarea id={id} value={value} maxLength={column.max} disabled={pending} onChange={(event) => onChange(event.target.value)} />
      : <Input id={id} type={column.format === "date" ? "date" : "text"} required={column.required} maxLength={column.max}
        value={value} disabled={pending} onChange={(event) => onChange(event.target.value)} />}
  </Field>;
}

function FinanceDatePicker({ id, value, disabled, onChange, dayMonth, className, label, displayValue }: {
  id?: string; value: string; disabled: boolean; onChange: (value: string) => void;
  dayMonth?: boolean; className?: string; label?: string; displayValue?: string;
}) {
  const [open, setOpen] = useState(false);
  // El año bisiesto permite escoger el 29 de febrero. Solo se guarda el día y el mes.
  const selected = dayMonth ? /^\d{4}$/.test(value) ? new Date(2000, Number(value.slice(2)) - 1, Number(value.slice(0, 2))) : undefined
    : value ? fromISODate(value) : undefined;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      {className
        ? <button type="button" className={className} aria-label={label} disabled={disabled}>{displayValue}</button>
        : <Button id={id} type="button" variant="outline" disabled={disabled} className="justify-start">{value || "DDMM"}</Button>}
    </PopoverTrigger>
    <PopoverContent align="start" className="w-auto p-0">
      <Calendar locale={es} mode="single" selected={selected} startMonth={dayMonth ? new Date(2000, 0) : undefined}
        endMonth={dayMonth ? new Date(2000, 11) : undefined} defaultMonth={selected ?? (dayMonth ? new Date(2000, new Date().getMonth()) : undefined)}
        formatters={dayMonth ? { formatCaption: (month) => format(month, "LLLL", { locale: es }) } : undefined}
        showOutsideDays={false} onSelect={(day) => {
          if (day) { onChange(dayMonth ? format(day, "ddMM") : toISODate(day)); setOpen(false); }
        }} />
      {!dayMonth && value && <Button variant="ghost" size="sm" onClick={() => { onChange(""); setOpen(false); }}>Quitar fecha</Button>}
    </PopoverContent>
  </Popover>;
}

function ChallengePicker({ id, clientId, initialClientId, value, challenges, pending, onChange }: {
  id: string; clientId?: string; initialClientId?: string; value: string; challenges: Challenge[]; pending: boolean; onChange: (value: string) => void;
}) {
  const [clientFilter, setClientFilter] = useState<string | null>(initialClientId ?? null);
  const [programFilter, setProgramFilter] = useState<string | null>(null);
  const scoped = clientId === undefined ? challenges : challenges.filter((challenge) => challenge.clientId === clientId);
  const byClient = scoped.filter((challenge) => clientId !== undefined || !clientFilter || challenge.clientId === clientFilter);
  const choices = byClient.filter((challenge) => !programFilter || challenge.programId === programFilter);
  const selected = scoped.find((challenge) => challenge.id === value);
  const clients = [...new Map(scoped.map(({ clientId, clientCode }) => [clientId, clientCode]))]
    .sort((a, b) => collator.compare(a[1], b[1])).map(([value, label]) => ({ value, label }));
  const programs = [...new Map(byClient.map(({ programId, programName, programCode }) => [programId, `${programCode} · ${programName}`]))]
    .sort((a, b) => collator.compare(a[1], b[1])).map(([value, label]) => ({ value, label }));
  return (
    <div className="grid gap-2">
    <div className="grid grid-cols-2 gap-2">
      <Field label="Cliente" htmlFor={`${id}-client`}>
        <FormSelect id={`${id}-client`} value={clientId ?? clientFilter} onChange={(next) => { setClientFilter(next); setProgramFilter(null); }}
          options={clients} emptyLabel={clientId === undefined ? "Todos los clientes" : undefined} disabled={pending || clientId !== undefined} />
      </Field>
      <Field label="Programa" htmlFor={`${id}-program`}>
        <FormSelect id={`${id}-program`} value={programFilter} onChange={setProgramFilter} options={programs}
          emptyLabel="Todos los programas" disabled={pending || clientId === ""} />
      </Field>
    </div>
    <Command className="h-auto border" filter={(_id, query, keywords) => normalize(query).trim().split(/\s+/)
      .every((term) => keywords?.[0]?.includes(term)) ? 1 : 0}>
      <CommandInput id={id} disabled={pending || clientId === ""} placeholder={clientId === "" ? "Selecciona primero un cliente" : "Buscar por nombre o código…"} />
      {selected && <p className="truncate px-2 py-1 text-xs font-medium">{selected.code} · {selected.name}</p>}
      {clientId !== "" && <CommandList className="max-h-72">
        <CommandEmpty>No se encontraron Challenges.</CommandEmpty>
        {choices.map((challenge) => <CommandItem key={challenge.id} value={challenge.id} keywords={[normalize(`${challenge.code} ${challenge.name}`)]}
          disabled={pending} onSelect={() => onChange(challenge.id)}>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{challenge.code} · {challenge.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{challenge.clientCode} · {challenge.programName}</span>
          </span>
          {challenge.id === value && <Check aria-hidden />}
        </CommandItem>)}
      </CommandList>}
    </Command>
    </div>
  );
}
