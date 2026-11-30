import type { Metadata } from "next";
import { Suspense } from "react";
import { GeneralSettingsForm } from "@/components/settings/general-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Configuración" };

export default function GeneralSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [settings, user] = await Promise.all([getSettings(), getCurrentUser()]);
  return <GeneralSettingsForm settings={settings} canEdit={canWrite(user, "admin")} />;
}
