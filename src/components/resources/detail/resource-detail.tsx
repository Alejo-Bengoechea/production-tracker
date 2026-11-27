"use client";

import {
  ChevronRight,
  Copy,
  CopyPlus,
  Hash,
  Link as LinkIcon,
  MoreHorizontal,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { TypeIcon } from "@/components/shared/icons";
import { ColorDot, ProgressBar } from "@/components/shared/misc";
import { UserAvatar } from "@/components/shared/user-avatar";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CLOSED_CATEGORIES, LANGUAGES } from "@/lib/constants";
import { formatDate, timeAgo } from "@/lib/domain/dates";
import {
  changeWorkflowAction,
  deleteResourcesAction,
  duplicateResourceAction,
  regenerateCodeAction,
} from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceDetail, ResourceOption } from "@/server/queries/resources";
import { InlineDate, OptionPicker, PriorityPicker, StagePicker, StatusPicker, UserPicker } from "../pickers";
import { useResourceRows } from "../use-resource-rows";
import { Comments } from "./comments";
import { Dependencies } from "./dependencies";
import { StagePipeline } from "./stage-pipeline";

export function ResourceDetailView({
  detail,
  lookups,
  options,
  today,
  canEdit,
  currentUser,
}: {
  detail: ResourceDetail;
  lookups: Lookups;
  options: ResourceOption[];
  today: string;
  canEdit: boolean;
  currentUser: { id: string; name: string; color: string; isAdmin: boolean };
}) {
  const router = useRouter();
  const api = useResourceRows([detail.row], lookups);
  const r = api.rows[0] ?? detail.row;
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingWorkflow, setPendingWorkflow] = useState<string | null>(null);

  const program = lookups.programs.find((p) => p.id === r.programId);
  const client = lookups.clients.find((c) => c.id === r.clientId);
  const project = lookups.projects.find((p) => p.id === r.projectId);
  const type = lookups.types.find((t) => t.id === r.typeId);
  const workflow = lookups.workflows.find((w) => w.id === r.workflowId);
  const creator = lookups.users.find((u) => u.id === detail.createdById);
  const closed = CLOSED_CATEGORIES.includes(r.statusCategory);
  const userList = lookups.users.map((u) => ({ id: u.id, name: u.name, color: u.color }));

  const runAction = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Error");
      else if (ok) toast.success(ok);
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Cabecera */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 text-[13px]">
        <Link href="/recursos" className="text-muted-foreground hover:text-foreground">
          Recursos
        </Link>
        <ChevronRight className="size-3.5 text-muted-foreground" />
        {program && (
          <>
            <Link href={`/programas/${program.id}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
              <ColorDot color={program.color} /> {program.name}
            </Link>
            <ChevronRight className="size-3.5 text-muted-foreground" />
          </>
        )}
        <span className="font-mono text-xs font-medium">{r.code}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard.writeText(window.location.href);
              toast.success("Enlace copiado");
            }}
          >
            <LinkIcon /> Copiar enlace
          </Button>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label="Más acciones">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  onSelect={() =>
                    startTransition(async () => {
                      const res = await duplicateResourceAction(r.id);
                      if (!res.ok) return void toast.error(res.error);
                      toast.success(`Copia creada: ${res.data.code}`);
                      router.push(`/recursos/${res.data.id}`);
                    })
                  }
                >
                  <CopyPlus /> Duplicar recurso
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => runAction(() => regenerateCodeAction(r.id), "Código regenerado")}>
                  <RefreshCw /> Regenerar código
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <div className={cn("flex min-h-0 flex-1 transition-opacity", pending && "opacity-70")}>
        {/* Columna principal */}
        <div className="min-w-0 flex-1 overflow-y-auto scrollbar-thin">
          <div className="mx-auto max-w-3xl px-8 py-8">
            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
              <TypeIcon icon={type?.icon} />
              {type?.name}
              {client && <span>· {client.name}</span>}
              {project && <span>· {project.code} {project.name}</span>}
            </div>
            <input
              key={r.title}
              defaultValue={r.title}
              disabled={!canEdit}
              aria-label="Título"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== r.title) api.update(r.id, { title: v });
                else e.target.value = r.title;
              }}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground disabled:opacity-100"
            />
            <p className="mt-1 text-xs text-muted-foreground" suppressHydrationWarning>
              Creado {detail.createdAt ? timeAgo(detail.createdAt) : ""}
              {creator ? ` por ${creator.name}` : ""} · Actualizado {timeAgo(new Date(r.updatedAt))}
            </p>

            <Textarea
              key={detail.description ?? ""}
              defaultValue={detail.description ?? ""}
              disabled={!canEdit}
              placeholder="Añade el briefing: objetivos de aprendizaje, público, materiales del SME, criterios de aceptación…"
              onBlur={(e) => {
                const v = e.target.value;
                if (v !== (detail.description ?? "")) api.update(r.id, { description: v || null });
              }}
              className="mt-5 min-h-24 resize-y border-transparent bg-transparent px-0 text-[14px] leading-relaxed shadow-none hover:border-border focus-visible:border-border focus-visible:px-3"
            />

            <Section title="Flujo de producción" subtitle={workflow?.name}>
              <StagePipeline
                resourceId={r.id}
                stages={detail.stages}
                lookups={lookups}
                today={today}
                dueDate={r.dueDate}
                canEdit={canEdit && !closed}
              />
            </Section>

            <Section title="Dependencias">
              <Dependencies
                resourceId={r.id}
                dependsOn={detail.dependsOn}
                blocking={detail.blocking}
                options={options}
                lookups={lookups}
                today={today}
                canEdit={canEdit}
              />
            </Section>

            <Section title="Conversación e historial">
              <Tabs defaultValue="comments">
                <TabsList variant="line" className="mb-4">
                  <TabsTrigger value="comments">Comentarios ({detail.comments.length})</TabsTrigger>
                  <TabsTrigger value="activity">Historial ({detail.activity.length})</TabsTrigger>
                </TabsList>
                <TabsContent value="comments">
                  <Comments resourceId={r.id} comments={detail.comments} users={userList} currentUser={currentUser} canEdit={canEdit} />
                </TabsContent>
                <TabsContent value="activity">
                  <ActivityFeed entries={detail.activity} users={userList} />
                </TabsContent>
              </Tabs>
            </Section>
          </div>
        </div>

        {/* Panel de propiedades */}
        <aside className="w-80 shrink-0 overflow-y-auto border-l bg-subtle/60 px-4 py-5 scrollbar-thin">
          <PropGroup title="Estado">
            <Prop label="Estado">
              <StatusPicker value={r.statusId} statuses={lookups.statuses} onChange={(v) => api.setStatus(r.id, v)} disabled={!canEdit} />
            </Prop>
            <Prop label="Etapa">
              <StagePicker value={r.currentStageId} stages={workflow?.stages ?? []} onChange={(v) => api.setStage(r.id, v)} disabled={!canEdit || closed} />
            </Prop>
            <Prop label="Prioridad">
              <PriorityPicker value={r.priority} onChange={(v) => api.setPriority(r.id, v)} disabled={!canEdit} />
            </Prop>
            <Prop label="Progreso">
              <div className="flex w-full items-center gap-2 px-1.5">
                <ProgressBar value={r.progress} />
                <span className="text-xs text-muted-foreground tabular">{r.progress}%</span>
              </div>
            </Prop>
          </PropGroup>

          <PropGroup title="Responsables">
            {lookups.roles.map((role) => (
              <Prop key={role.id} label={role.key} hint={role.name}>
                <UserPicker
                  value={r.assignments[role.id]}
                  users={lookups.users}
                  role={role}
                  onChange={(u) => api.assign(r.id, role.id, u)}
                  disabled={!canEdit}
                />
              </Prop>
            ))}
          </PropGroup>

          <PropGroup title="Plazos">
            <Prop label="Solicitud">
              <InlineDate value={r.requestedAt} onChange={(v) => api.update(r.id, { requestedAt: v })} disabled={!canEdit} ariaLabel="Fecha de solicitud" />
            </Prop>
            <Prop label="Inicio">
              <InlineDate value={r.startDate} onChange={(v) => api.update(r.id, { startDate: v })} disabled={!canEdit} ariaLabel="Fecha de inicio" />
            </Prop>
            <Prop label="Deadline">
              <InlineDate
                value={r.dueDate}
                onChange={(v) => api.update(r.id, { dueDate: v })}
                disabled={!canEdit}
                ariaLabel="Deadline"
                className={cn(!closed && r.dueDate && r.dueDate < today && "font-medium text-danger")}
              />
            </Prop>
            <Prop label="Entrega">
              <InlineDate value={r.deliveredAt} onChange={(v) => api.update(r.id, { deliveredAt: v })} disabled={!canEdit} ariaLabel="Fecha de entrega" />
            </Prop>
          </PropGroup>

          <PropGroup title="Clasificación">
            <Prop label="Programa">
              <OptionPicker
                value={r.programId}
                label="Programa"
                disabled={!canEdit}
                options={lookups.programs.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}`, icon: <ColorDot color={p.color} /> }))}
                onChange={(v) => v && api.update(r.id, { programId: v }, { projectId: null })}
              />
            </Prop>
            <Prop label="Proyecto">
              <OptionPicker
                value={r.projectId}
                label="Proyecto"
                allowEmpty="Sin proyecto"
                disabled={!canEdit}
                options={lookups.projects.filter((p) => p.programId === r.programId).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
                onChange={(v) => api.update(r.id, { projectId: v })}
              />
            </Prop>
            <Prop label="Tipo">
              <OptionPicker
                value={r.typeId}
                label="Tipo"
                disabled={!canEdit}
                options={lookups.types.map((t) => ({ value: t.id, label: t.name, icon: <TypeIcon icon={t.icon} /> }))}
                onChange={(v) => v && api.update(r.id, { typeId: v })}
              />
            </Prop>
            <Prop label="Flujo">
              <OptionPicker
                value={r.workflowId}
                label="Flujo de producción"
                disabled={!canEdit}
                options={lookups.workflows.map((w) => ({ value: w.id, label: w.name, hint: `${w.stages.length}` }))}
                onChange={(v) => v && setPendingWorkflow(v)}
              />
            </Prop>
          </PropGroup>

          <PropGroup title="Producción">
            <Prop label="Horas est.">
              <NumberField value={r.estimatedHours} suffix="h" disabled={!canEdit} onSave={(v) => api.update(r.id, { estimatedHours: v ?? 0 })} />
            </Prop>
            <Prop label="Duración">
              <NumberField value={r.durationMinutes} suffix="min" disabled={!canEdit} onSave={(v) => api.update(r.id, { durationMinutes: v })} />
            </Prop>
            <Prop label="Idioma">
              <OptionPicker value={r.language} options={LANGUAGES} disabled={!canEdit} onChange={(v) => v && api.update(r.id, { language: v })} />
            </Prop>
            <Prop label="Versión">
              <TextField value={r.version} disabled={!canEdit} onSave={(v) => v && api.update(r.id, { version: v })} />
            </Prop>
          </PropGroup>

          <PropGroup title="Codificación">
            <Prop label="Código">
              <CodeField code={r.code} disabled={!canEdit} onSave={(v) => api.update(r.id, { code: v })} />
            </Prop>
            <Prop label="Cód. externo" hint="LMS / sistema del cliente">
              <TextField value={r.externalCode ?? ""} placeholder="Añadir…" disabled={!canEdit} onSave={(v) => api.update(r.id, { externalCode: v || null })} />
            </Prop>
            <Prop label="Etiquetas">
              <TagsField tags={r.tags} disabled={!canEdit} onSave={(tags) => api.update(r.id, { tags })} />
            </Prop>
          </PropGroup>

          {r.blockedBy > 0 && (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
              Depende de {r.blockedBy} {r.blockedBy === 1 ? "recurso que aún no se ha entregado" : "recursos que aún no se han entregado"}.
            </p>
          )}
          {creator && (
            <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <UserAvatar user={creator} size="xs" /> Solicitado el {formatDate(r.requestedAt, "d MMM yyyy")}
            </div>
          )}
        </aside>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar {r.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán sus etapas, comentarios y dependencias. El historial de actividad se conserva. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                startTransition(async () => {
                  const res = await deleteResourcesAction([r.id]);
                  if (!res.ok) return void toast.error(res.error);
                  toast.success(`${r.code} eliminado`);
                  router.push("/recursos");
                })
              }
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingWorkflow} onOpenChange={(o) => !o && setPendingWorkflow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cambiar el flujo de producción?</AlertDialogTitle>
            <AlertDialogDescription>
              Las etapas actuales se sustituirán por las del flujo «{lookups.workflows.find((w) => w.id === pendingWorkflow)?.name}»
              y se replanificarán desde la fecha de inicio. El progreso de las etapas se reinicia.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const wf = pendingWorkflow!;
                setPendingWorkflow(null);
                runAction(() => changeWorkflowAction(r.id, wf), "Flujo actualizado");
              }}
            >
              Cambiar flujo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 flex items-baseline gap-2 text-sm font-semibold">
        {title}
        {subtitle && <span className="text-xs font-normal text-muted-foreground">{subtitle}</span>}
      </h2>
      {children}
    </section>
  );
}

function PropGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <p className="mb-1.5 px-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="grid gap-0.5">{children}</div>
    </div>
  );
}

function Prop({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-8 grid-cols-[88px_1fr] items-center gap-2">
      <span className="truncate px-1.5 text-xs text-muted-foreground" title={hint}>
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const fieldClass =
  "h-7 w-full rounded-md bg-transparent px-1.5 text-[13px] outline-none transition-colors hover:bg-accent focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-70";

function TextField({
  value,
  onSave,
  disabled,
  placeholder,
}: {
  value: string;
  onSave: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <input
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      disabled={disabled}
      className={fieldClass}
      onBlur={(e) => e.target.value.trim() !== value && onSave(e.target.value.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function NumberField({
  value,
  onSave,
  suffix,
  disabled,
}: {
  value: number | null;
  onSave: (value: number | null) => void;
  suffix: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center">
      <input
        key={String(value)}
        type="number"
        min={0}
        step="0.5"
        defaultValue={value ?? ""}
        disabled={disabled}
        className={cn(fieldClass, "w-20 tabular")}
        onBlur={(e) => {
          const v = e.target.value === "" ? null : Number(e.target.value);
          if (v !== value) onSave(v);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <span className="text-xs text-muted-foreground">{suffix}</span>
    </div>
  );
}

function CodeField({ code, onSave, disabled }: { code: string; onSave: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          disabled={disabled}
          className="flex h-7 items-center gap-1 rounded-md px-1.5 font-mono text-xs font-medium hover:bg-accent"
        >
          <Hash className="size-3 text-muted-foreground" />
          {code}
        </PopoverTrigger>
        <PopoverContent className="w-64" align="start">
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(new FormData(e.currentTarget).get("code") ?? "").trim();
              if (v && v !== code) onSave(v);
              setOpen(false);
            }}
          >
            <p className="text-xs text-muted-foreground">
              El código se genera con la plantilla de Configuración. Puedes sobrescribirlo manualmente.
            </p>
            <Input name="code" defaultValue={code} className="font-mono uppercase" autoFocus />
            <Button size="sm" type="submit">
              Guardar código
            </Button>
          </form>
        </PopoverContent>
      </Popover>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label="Copiar código"
        onClick={() => {
          void navigator.clipboard.writeText(code);
          toast.success("Código copiado");
        }}
      >
        <Copy />
      </Button>
    </div>
  );
}

function TagsField({ tags, onSave, disabled }: { tags: string[]; onSave: (tags: string[]) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1 px-1 py-1">
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-0.5 rounded bg-background px-1.5 py-0.5 text-[11px] ring-1 ring-border">
          {t}
          {!disabled && (
            <button type="button" aria-label={`Quitar ${t}`} onClick={() => onSave(tags.filter((x) => x !== t))} className="text-muted-foreground hover:text-foreground">
              <X className="size-2.5" />
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <input
          placeholder="+ etiqueta"
          className="h-6 w-20 bg-transparent px-1 text-[11px] outline-none placeholder:text-muted-foreground"
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const v = e.currentTarget.value.trim();
            if (v && !tags.includes(v)) onSave([...tags, v]);
            e.currentTarget.value = "";
          }}
        />
      )}
    </div>
  );
}
