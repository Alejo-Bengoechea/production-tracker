"use client";

import { ChevronsUpDown, FlaskConical, Monitor, Moon, Sun, LogOut } from "lucide-react";
import { useTheme } from "next-themes";
import { useTransition } from "react";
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
import { signOutAction, startDummySessionAction, stopDummySessionAction } from "@/server/actions/session";
import { useAction } from "@/lib/use-action";

interface MenuUser {
  id: string;
  name: string;
  color: string;
  access: AccessLevel;
  photoVersion?: number;
}

export function UserMenu({
  user,
  readOnly,
  dummySession,
  dummyAccounts,
}: {
  user: MenuUser & { roleName: string | null };
  readOnly: boolean;
  dummySession: boolean;
  dummyAccounts: { id: string; name: string }[];
}) {
  const { theme, setTheme } = useTheme();
  const [pending, startTransition] = useTransition();
  const { pending: switching, run } = useAction();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent"
          disabled={pending || switching || readOnly}
        >
          <UserAvatar user={user} size="lg" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-medium text-foreground">{user.name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {user.roleName ?? ACCESS_META[user.access].label}
            </span>
          </span>
          {!readOnly && <ChevronsUpDown className="size-3.5 text-muted-foreground" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="start" className="w-60">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {ACCESS_META[user.access].label} · {ACCESS_META[user.access].description}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => startTransition(async () => {
          if (dummySession) await stopDummySessionAction();
          else await signOutAction();
        })}>
          <LogOut className="size-4" /> {dummySession ? "Volver a mi sesión" : "Cerrar sesión"}
        </DropdownMenuItem>
        {dummyAccounts.length > 0 && <DropdownMenuSub>
          <DropdownMenuSubTrigger><FlaskConical className="size-4" /> Cambiar a sesión dummy</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {dummyAccounts.map(({ id, name }) => <DropdownMenuItem key={id} onSelect={() => run(() => startDummySessionAction(id))}>
              {name}
            </DropdownMenuItem>)}
          </DropdownMenuSubContent>
        </DropdownMenuSub>}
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
