import {
  ArrowRightLeft,
  CircleDot,
  GitCommitVertical,
  MessageSquare,
  Trash2,
  UserRoundPlus,
} from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import type { Activity } from "@/db/schema";
import { describeActivity, type ActivityTone } from "@/lib/activity-format";
import { formatTimestamp, timeAgo } from "@/lib/domain/dates";
import { UserAvatar } from "./user-avatar";

const TONE_ICON: Record<ActivityTone, typeof CircleDot> = {
  default: GitCommitVertical,
  status: CircleDot,
  stage: ArrowRightLeft,
  comment: MessageSquare,
  danger: Trash2,
  assign: UserRoundPlus,
};

export function ActivityFeed({
  entries,
  users,
  showEntity = false,
  dense = false,
}: {
  entries: Activity[];
  users: { id: string; name: string; color: string }[];
  showEntity?: boolean;
  dense?: boolean;
}) {
  const byId = new Map(users.map((u) => [u.id, u]));
  if (!entries.length) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Sin actividad registrada.</p>;
  }
  return (
    <ol className="relative">
      {entries.map((a, i) => {
        const user = a.userId ? byId.get(a.userId) : undefined;
        const { text, tone } = describeActivity(a);
        const Icon = TONE_ICON[tone];
        return (
          <li key={a.id} className={cn("relative flex gap-3", dense ? "pb-3" : "pb-4")}>
            {i < entries.length - 1 && <span className="absolute left-[11px] top-6 h-full w-px bg-border" aria-hidden />}
            <span className="relative z-[1] flex size-6 shrink-0 items-center justify-center rounded-full border bg-background">
              {user && !dense ? <UserAvatar user={user} size="sm" /> : <Icon className={cn("size-3", tone === "danger" ? "text-danger" : "text-muted-foreground")} />}
            </span>
            <div className="min-w-0 flex-1 pt-0.5 text-[13px] leading-snug">
              <span className="font-medium">{user?.name ?? "Sistema"}</span>{" "}
              <span className="text-muted-foreground">{text}</span>
              {showEntity && a.entityLabel && (
                <>
                  {" "}
                  {a.resourceId ? (
                    <Link href={`/recursos/${a.resourceId}`} className="font-mono text-xs text-foreground/80 hover:underline">
                      {a.entityLabel}
                    </Link>
                  ) : a.entityType === "resource" ? (
                    <span className="font-mono text-xs text-muted-foreground line-through">{a.entityLabel}</span>
                  ) : null}
                </>
              )}
              <span
                className="ml-1.5 whitespace-nowrap text-xs text-muted-foreground/80"
                title={formatTimestamp(a.createdAt)}
                suppressHydrationWarning
              >
                · {timeAgo(a.createdAt)}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
