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
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { TypeIcon } from "@/components/shared/icons";
import { ColorDot } from "@/components/shared/misc";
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
import { CHALLENGE_VERSION_PATTERN, LANGUAGES } from "@/lib/constants";
import { formatDate, timeAgo } from "@/lib/domain/dates";
import {
  deleteResourcesAction,
  changeWorkflowAction,
  duplicateResourceAction,
  moveResourceFromDetailAction,
  regenerateCodeAction,
} from "@/server/actions/resources";
import type { Lookups } from "@/server/queries/lookups";
import type { ResourceDetail, ResourceOption } from "@/server/queries/resources";
import { InlineDate, MultiOptionPicker, OptionPicker, StatePicker, UserPicker } from "../pickers";
import { ProductionStatusPicker } from "../production-status-picker";
import { useResourceRows } from "../use-resource-rows";
import { Comments } from "./comments";
import { Dependencies } from "./dependencies";

export function ResourceDetailView({
  detail,
  lookups,
  options,
  today,
  canEdit,
  canComment,
  currentUser,
}: {
  detail: ResourceDetail;
  lookups: Lookups;
  options: ResourceOption[];
  today: string;
  canEdit: boolean;
  canComment: boolean;
  currentUser: { id: string; name: string; color: string; isAdmin: boolean };
}) {
  const router = useRouter();
  const api = useResourceRows([detail.row]);
  const r = api.rows[0] ?? detail.row;
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const program = lookups.programs.find((p) => p.id === r.programId);
  const client = lookups.clients.find((c) => c.id === r.clientId);
  const project = lookups.projects.find((p) => p.id === r.projectId);
  const type = lookups.types.find((t) => t.id === r.typeId);
  const creator = lookups.users.find((u) => u.id === detail.createdById);
  const closed = r.state === "archived";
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
          Challenges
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
                  <CopyPlus /> Duplicar challenge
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
              {client && <span>· {client.name} ({client.code})</span>}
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

            <Section title="Dependencias">
              <Dependencies
                resourceId={r.id}
                dependsOn={detail.dependsOn}
                blocking={detail.blocking}
                options={options}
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
                  <Comments resourceId={r.id} comments={detail.comments} users={userList} currentUser={currentUser} canEdit={canComment} />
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
            <Prop label="Producción">
              <ProductionStatusPicker value={r.productionStatus} onChange={(status) => api.setProductionStatus(r, status)}
                disabled={!canEdit || !r.production} />
            </Prop>
            <Prop label="Visualización">
              <StatePicker value={r.state} onChange={(v) => api.setState(r.id, v)} disabled={!canEdit} />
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
            <Prop label="Flujo de producción">
              <OptionPicker value={r.workflowId} label="Flujo de producción" disabled={!canEdit || pending}
                options={lookups.workflows.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(id) => id && startTransition(async () => {
                  const result = await changeWorkflowAction(r.id, id);
                  if (!result.ok) toast.error(result.error);
                })} />
            </Prop>
            <Prop label="Programa">
              <OptionPicker
                value={r.programId}
                label="Programa"
                disabled={!canEdit}
                options={lookups.programs.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}`, icon: <ColorDot color={p.color} /> }))}
                onChange={(id) => id && startTransition(async () => {
                  const result = await moveResourceFromDetailAction(r.id, id);
                  if (!result.ok) toast.error(result.error);
                })}
              />
            </Prop>
            <Prop label="Journey">
              <OptionPicker
                value={r.projectId}
                label="Journey"
                allowEmpty="Sin journey"
                disabled={!canEdit}
                options={lookups.projects.filter((p) => p.programId === r.programId).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
                onChange={(v) => api.update(r.id, { projectId: v })}
              />
            </Prop>
            <Prop label="Tipos">
              <MultiOptionPicker
                value={[r.typeId, ...r.additionalTypeIds]}
                label="Tipos"
                disabled={!canEdit}
                options={lookups.types.map((t) => ({ value: t.id, label: t.name }))}
                onChange={([typeId, ...additionalTypeIds]) => typeId && api.update(r.id, { typeId, additionalTypeIds })}
              />
            </Prop>
          </PropGroup>

          <PropGroup title="Producción">
            <Prop label="Idiomas">
              <MultiOptionPicker value={r.languages} options={LANGUAGES} disabled={!canEdit} onChange={(v) => v.length && api.update(r.id, { languages: v })} />
            </Prop>
            <Prop label="Versión">
              <TextField value={r.version} disabled={!canEdit} pattern={CHALLENGE_VERSION_PATTERN} onSave={(v) => api.update(r.id, { version: v })} />
            </Prop>
          </PropGroup>

          <PropGroup title="Codificación">
            <Prop label="Código">
              <CodeField code={r.code} disabled={!canEdit} onSave={(v) => api.update(r.id, { code: v })} />
            </Prop>
          </PropGroup>


          {r.blockedBy > 0 && (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
              Depende de {r.blockedBy} {r.blockedBy === 1 ? "challenge que aún no se ha entregado" : "challenges que aún no se han entregado"}.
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
              Se eliminarán sus comentarios y dependencias. El historial de actividad se conserva. Esta acción no se puede deshacer.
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
  pattern,
}: {
  value: string;
  onSave: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  pattern?: string;
}) {
  return (
    <input
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      pattern={pattern}
      required={!!pattern}
      inputMode={pattern ? "numeric" : undefined}
      disabled={disabled}
      className={fieldClass}
      onBlur={(e) => {
        const input = e.currentTarget;
        if (!input.validity.valid) {
          toast.error("La versión debe ser un número entero positivo.");
          input.value = value;
          return;
        }
        if (input.value.trim() !== value) onSave(input.value.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.value = value;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
    />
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
