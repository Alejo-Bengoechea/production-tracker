import {
  ClipboardCheck,
  File,
  FileText,
  Gamepad2,
  Headphones,
  Image as ImageIcon,
  MonitorPlay,
  Presentation,
  Video,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import type { Priority } from "@/db/schema";
import type { ChallengeDisplayState } from "@/lib/domain/challenge-state";
import { CHALLENGE_STATE_META, PRIORITY_META } from "@/lib/constants";

const TYPE_ICONS: Record<string, LucideIcon> = {
  "monitor-play": MonitorPlay,
  video: Video,
  zap: Zap,
  image: ImageIcon,
  "clipboard-check": ClipboardCheck,
  "file-text": FileText,
  presentation: Presentation,
  headphones: Headphones,
  gamepad: Gamepad2,
  file: File,
};

export function TypeIcon({ icon, className }: { icon: string | undefined; className?: string }) {
  const Icon = TYPE_ICONS[icon ?? "file"] ?? File;
  return <Icon className={cn("size-3.5 text-muted-foreground", className)} aria-hidden />;
}

/** Icono de estado (Activo / Inactivo / Archivado): un punto de color coherente con el resto de la app. */
export function StateIcon({ state, className }: { state: ChallengeDisplayState; className?: string }) {
  const meta = CHALLENGE_STATE_META[state];
  return (
    <svg
      className={cn("size-3.5 shrink-0", state === "archived" && "grayscale", className)}
      viewBox="0 0 14 14"
      aria-hidden
    >
      <circle cx="7" cy="7" r="5.5" fill={meta.color} />
    </svg>
  );
}

/** Icono de prioridad: barras de señal + urgente destacado. */
export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  const cls = cn("size-3.5 shrink-0", className);
  if (priority === "urgent") {
    return (
      <svg className={cls} viewBox="0 0 14 14" aria-hidden>
        <rect x="1" y="1" width="12" height="12" rx="3" fill={PRIORITY_META.urgent.color} />
        <rect x="6.25" y="3.5" width="1.5" height="4.5" rx="0.5" fill="white" />
        <rect x="6.25" y="9.25" width="1.5" height="1.5" rx="0.5" fill="white" />
      </svg>
    );
  }
  if (priority === "none") {
    return (
      <svg className={cls} viewBox="0 0 14 14" aria-hidden>
        {[2, 6, 10].map((x) => (
          <rect key={x} x={x} y="6.25" width="2.5" height="1.5" rx="0.5" className="fill-muted-foreground/60" />
        ))}
      </svg>
    );
  }
  const level = priority === "high" ? 3 : priority === "medium" ? 2 : 1;
  return (
    <svg className={cls} viewBox="0 0 14 14" aria-hidden>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 4}
          y={9 - i * 3}
          width="3"
          height={3 + i * 3}
          rx="0.75"
          className={i < level ? "fill-foreground/75" : "fill-muted-foreground/25"}
        />
      ))}
    </svg>
  );
}
