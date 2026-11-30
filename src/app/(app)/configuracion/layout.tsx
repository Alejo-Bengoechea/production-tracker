import { Settings, ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsNav } from "@/components/settings/settings-nav";
import { getCurrentUser, hasAccess } from "@/server/auth";

export default function SettingsLayout({ children }: LayoutProps<"/configuracion">) {
  return (
    <>
      <PageHeader title="Configuración" icon={Settings} />
      <div className="flex min-h-0 flex-1">
        <aside className="w-60 shrink-0 border-r p-3">
          <SettingsNav />
        </aside>
        <div className="min-w-0 flex-1 overflow-y-auto scrollbar-thin">
          <div className="mx-auto max-w-4xl p-6">
            <Suspense fallback={null}>
              <AccessNotice />
            </Suspense>
            {children}
          </div>
        </div>
      </div>
    </>
  );
}

async function AccessNotice() {
  const user = await getCurrentUser();
  if (user.readOnly || hasAccess(user, "admin")) return null;
  return (
    <p className="mb-4 flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
      <ShieldAlert className="size-4 text-warning" />
      La mayoría de los ajustes requieren acceso Admin. Los managers pueden gestionar clientes, programas y proyectos Workspace.
    </p>
  );
}
