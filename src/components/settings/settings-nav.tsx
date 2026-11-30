"use client";

import { BadgeCheck, Building2, Contact, FolderKanban, GitBranch, Shapes, SlidersHorizontal, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const ITEMS = [
  { href: "/configuracion", label: "General y codificación", icon: SlidersHorizontal },
  { href: "/configuracion/usuarios", label: "Usuarios", icon: Users },
  { href: "/configuracion/personas", label: "Personas asignables", icon: Contact },
  { href: "/configuracion/roles", label: "Roles", icon: BadgeCheck },
  { href: "/configuracion/flujos", label: "Flujos de producción", icon: GitBranch },
  { href: "/configuracion/tipos", label: "Tipos de challenge", icon: Shapes },
  { href: "/configuracion/clientes", label: "Clientes", icon: Building2 },
  { href: "/configuracion/proyectos-workspace", label: "Proyectos Workspace", icon: FolderKanban },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-px" aria-label="Secciones de configuración">
      {ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] transition-colors",
              active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
