import { Bell, CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cn } from "cn";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/misc";
import { Skeleton } from "@/components/ui/skeleton";
import { ALERT_META, type AlertKind, type AlertSeverity } from "@/lib/domain/alerts";
import { formatDate } from "@/lib/domain/dates";
import { firstParam } from "@/lib/filters";
import { getAlerts } from "@/server/queries/insights";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Alertas" };

const SEVERITY: Record<AlertSeverity, { label: string; icon: typeof TriangleAlert; className: string }> = {
  high: { label: "Crítica", icon: CircleAlert, className: "text-viz-critical" },
  medium: { label: "Atención", icon: TriangleAlert, className: "text-viz-warning" },
  low: { label: "Aviso", icon: Info, className: "text-muted-foreground" },
};

export default function AlertsPage(props: PageProps<"/alertas">) {
  return (
    <>
      <PageHeader title="Alertas y plazos" icon={Bell} />
      <PageBody>
        <Suspense fallback={<div className="grid gap-3 p-6">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>}>
          <AlertsContent searchParams={props.searchParams} />
        </Suspense>
      </PageBody>
    </>
  );
}

async function AlertsContent({ searchParams }: Pick<PageProps<"/alertas">, "searchParams">) {
  const params = await searchParams;
  const kind = firstParam(params.tipo) as AlertKind | undefined;
  const [alerts, settings] = await Promise.all([getAlerts(), getSettings()]);
  const counts = new Map<AlertKind, number>();
  for (const a of alerts) counts.set(a.kind, (counts.get(a.kind) ?? 0) + 1);
  const visible = kind ? alerts.filter((a) => a.kind === kind) : alerts;
  const kinds = (Object.keys(ALERT_META) as AlertKind[]).filter((k) => counts.has(k));

  return (
    <div className="mx-auto grid max-w-5xl gap-4 p-6">
      <p className="text-sm text-muted-foreground">
        Las alertas se calculan en tiempo real a partir de deadlines, etapas planificadas, dependencias y capacidad del equipo.
        «Vence pronto» avisa con {settings.alertDays} días de antelación (configurable).
      </p>
      <div className="flex flex-wrap gap-2">
        <Chip href="/alertas" active={!kind} label="Todas" count={alerts.length} />
        {kinds.map((k) => (
          <Chip key={k} href={`/alertas?tipo=${k}`} active={kind === k} label={ALERT_META[k].label} count={counts.get(k) ?? 0} severity={ALERT_META[k].severity} />
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={Bell} title="Sin alertas" description="La producción está bajo control." />
      ) : (
        <ul className="grid grid-cols-1 divide-y rounded-xl border bg-card">
          {visible.map((a) => {
            const sev = SEVERITY[a.severity];
            return (
              <li key={a.id}>
                <Link
                  href={a.resourceId ? `/recursos/${a.resourceId}` : a.userId ? "/equipo" : "/"}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-subtle"
                >
                  <sev.icon className={cn("size-4 shrink-0", sev.className)} aria-label={sev.label} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground">{a.detail}</p>
                  </div>
                  <span className="hidden rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground sm:inline">{ALERT_META[a.kind].label}</span>
                  {a.date && <span className="w-20 text-right text-xs text-muted-foreground tabular">{formatDate(a.date)}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Chip({
  href,
  active,
  label,
  count,
  severity,
}: {
  href: string;
  active: boolean;
  label: string;
  count: number;
  severity?: AlertSeverity;
}) {
  const Icon = severity ? SEVERITY[severity].icon : null;
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors",
        active ? "border-primary/40 bg-primary/8 font-medium" : "bg-background text-muted-foreground hover:text-foreground",
      )}
    >
      {Icon && <Icon className={cn("size-3.5", SEVERITY[severity!].className)} />}
      {label}
      <span className="tabular text-muted-foreground">{count}</span>
    </Link>
  );
}
