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
import type { Priority, StatusCategory } from "@/db/schema";
import { PRIORITY_META } from "@/lib/constants";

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

/** Icono de estado al estilo Linear: el relleno comunica la categoría. */
export function StatusIcon({
  category,
  color,
  className,
}: {
  category: StatusCategory;
  color: string;
  className?: string;
}) {
  const common = { className: cn("size-3.5 shrink-0", className), viewBox: "0 0 14 14", "aria-hidden": true };
  switch (category) {
    case "backlog":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="2 2" />
        </svg>
      );
    case "unstarted":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke={color} strokeWidth="1.5" />
        </svg>
      );
    case "started":
    case "review": {
      const fraction = category === "started" ? 0.5 : 0.75;
      const angle = fraction * 2 * Math.PI;
      const x = 7 + 3.5 * Math.sin(angle);
      const y = 7 - 3.5 * Math.cos(angle);
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke={color} strokeWidth="1.5" />
          <path d={`M7 7 L7 3.5 A3.5 3.5 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y} Z`} fill={color} />
        </svg>
      );
    }
    case "blocked":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="6" fill={color} />
          <rect x="3.75" y="6.1" width="6.5" height="1.8" rx="0.6" fill="white" />
        </svg>
      );
    case "completed":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="6" fill={color} />
          <path d="M4.3 7.2 6.2 9 9.8 5.2" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "canceled":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="6" fill={color} />
          <path d="M5 5l4 4M9 5l-4 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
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
