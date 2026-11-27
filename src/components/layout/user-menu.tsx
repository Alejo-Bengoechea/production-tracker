"use client";

import { Check, ChevronsUpDown, Monitor, Moon, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { useTransition } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AccessLevel } from "@/db/schema";
import { ACCESS_META } from "@/lib/constants";
import { switchUserAction } from "@/server/actions/session";

interface MenuUser {
  id: string;
  name: string;
  color: string;
  access: AccessLevel;
}

export function UserMenu({
  user,
  users,
}: {
  user: MenuUser & { roleName: string | null };
  users: MenuUser[];
}) {
  const { theme, setTheme } = useTheme();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent"
          disabled={pending}
        >
          <UserAvatar user={user} size="lg" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-medium text-foreground">{user.name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {user.roleName ?? ACCESS_META[user.access].label}
            </span>
          </span>
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {ACCESS_META[user.access].label} · {ACCESS_META[user.access].description}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <UserRound className="size-4" /> Cambiar de usuario
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-80 w-60 overflow-y-auto">
            {users.map((u) => (
              <DropdownMenuItem
                key={u.id}
                onSelect={() =>
                  startTransition(async () => {
                    const res = await switchUserAction(u.id);
                    if (res.ok) toast.success(`Ahora trabajas como ${res.data}`);
                    else toast.error(res.error);
                  })
                }
              >
                <UserAvatar user={u} size="sm" />
                <span className="flex-1 truncate">{u.name}</span>
                {u.id === user.id && <Check className="size-3.5" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Sun className="size-4" /> Tema
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-40">
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              <DropdownMenuRadioItem value="light">
                <Sun className="size-4" /> Claro
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">
                <Moon className="size-4" /> Oscuro
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">
                <Monitor className="size-4" /> Sistema
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
