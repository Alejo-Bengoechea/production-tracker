import { TriangleAlert } from "lucide-react";

export function VacationConflict({ conflicts }: { conflicts?: string[] }) {
  if (!conflicts?.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center text-warning" role="img"
      aria-label={`Conflicto de vacaciones: ${conflicts.join("; ")}`}
      title={`Conflicto de vacaciones\n${conflicts.join("\n")}`}>
      <TriangleAlert className="size-3.5" aria-hidden />
    </span>
  );
}
