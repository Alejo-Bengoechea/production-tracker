"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/shared/form-controls";
import { SectionCard } from "@/components/shared/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WORKSPACE_PREFIX } from "@/lib/finance";
import { useAction } from "@/lib/use-action";
import { createWorkspaceProjectAction } from "@/server/actions/finance";

export function WorkspaceProjectsManager({ codes, canEdit }: { codes: string[]; canEdit: boolean }) {
  const [code, setCode] = useState("");
  const { pending, run } = useAction();
  return (
    <SectionCard title="Proyectos Workspace">
      {canEdit && <form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (code.length !== 6 || pending) return;
        run(() => createWorkspaceProjectAction(code), { success: "Proyecto registrado", onSuccess: () => setCode("") });
      }}>
        <Field label="Código de proyecto" htmlFor="workspace-project-code">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm text-muted-foreground">{WORKSPACE_PREFIX}</span>
            <Input id="workspace-project-code" className="w-32" required inputMode="numeric" placeholder="000000" maxLength={6}
              disabled={pending} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
          </div>
        </Field>
        <Button type="submit" disabled={pending || code.length !== 6}><Plus /> Registrar</Button>
      </form>}
      <ul aria-label="Proyectos registrados" className="divide-y rounded-lg border">
        {codes.map((value) => <li key={value} className="px-3 py-2 font-mono text-sm">{WORKSPACE_PREFIX}{value}</li>)}
      </ul>
    </SectionCard>
  );
}
