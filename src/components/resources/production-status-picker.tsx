"use client";

import { Check } from "lucide-react";
import { cn } from "cn";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CHALLENGE_STATUSES, type ChallengeStatus } from "@/db/schema";
import { CHALLENGE_STATUS_META } from "@/lib/domain/challenge-pipeline";

export function ProductionStatusPicker({
  value,
  disabled,
  onChange,
}: {
  value: ChallengeStatus;
  disabled: boolean;
  onChange: (status: ChallengeStatus) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className={cn(
          "h-6 w-full rounded px-2 text-[11px] font-bold tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-ring",
          CHALLENGE_STATUS_META[value].className,
        )}
        aria-label="Estado de producción"
      >
        {CHALLENGE_STATUS_META[value].label}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-36" align="start">
        {CHALLENGE_STATUSES.map((s) => (
          <DropdownMenuItem key={s} onSelect={() => s !== value && onChange(s)}>
            <span className={cn("flex-1 rounded px-2 py-0.5 text-center text-[11px] font-bold", CHALLENGE_STATUS_META[s].className)}>
              {CHALLENGE_STATUS_META[s].label}
            </span>
            {s === value && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
