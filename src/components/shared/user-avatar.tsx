import { cn } from "cn";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const SIZES = {
  xs: "size-4 text-[8px]",
  sm: "size-5 text-[9px]",
  md: "size-6 text-[10px]",
  lg: "size-8 text-xs",
  xl: "size-10 text-sm",
};

export function UserAvatar({
  user,
  size = "md",
  className,
  ring,
}: {
  user: { id?: string; name: string; color: string; photoVersion?: number } | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
  ring?: boolean;
}) {
  if (!user) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground",
          SIZES[size],
          className,
        )}
        aria-label="Sin asignar"
      />
    );
  }
  const hasPhoto = !!user.id && !!user.photoVersion;
  return (
    <span
      title={user.name}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold text-white",
        ring && "ring-2 ring-background",
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: user.color }}
    >
      {hasPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/avatar/${user.id}?v=${user.photoVersion}`} alt={user.name} className="size-full object-cover" />
      ) : (
        initials(user.name)
      )}
    </span>
  );
}

export function AvatarStack({
  users,
  size = "sm",
  max = 3,
}: {
  users: ({ id: string; name: string; color: string } | undefined)[];
  size?: keyof typeof SIZES;
  max?: number;
}) {
  const list = users.filter((u): u is { id: string; name: string; color: string } => !!u);
  const unique = list.filter((u, i) => list.findIndex((x) => x.id === u.id) === i);
  if (!unique.length) return <UserAvatar user={null} size={size} />;
  return (
    <span className="flex -space-x-1.5">
      {unique.slice(0, max).map((u) => (
        <UserAvatar key={u.id} user={u} size={size} ring />
      ))}
      {unique.length > max && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full bg-muted font-medium text-muted-foreground ring-2 ring-background",
            SIZES[size],
          )}
        >
          +{unique.length - max}
        </span>
      )}
    </span>
  );
}
