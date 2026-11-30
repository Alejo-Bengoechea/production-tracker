"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ui, type CreateDefaults } from "@/lib/ui-store";

export function NewResourceButton({
  defaults,
  label = "Nuevo challenge",
  variant = "default",
}: {
  defaults?: CreateDefaults;
  label?: string;
  variant?: "default" | "outline";
}) {
  return (
    <Button size="sm" variant={variant} onClick={() => ui.openCreate(defaults)}>
      <Plus /> {label}
    </Button>
  );
}
