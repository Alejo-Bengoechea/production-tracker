import { Suspense } from "react";
import { GlobalOverlays } from "@/components/layout/global-overlays";
import { Sidebar } from "@/components/layout/sidebar";
import { DummySessionBanner, UserPreviewBanner } from "@/components/layout/user-preview";
import { ACCESS_META } from "@/lib/constants";
import { DeleteConfirmationProvider } from "@/components/shared/delete-confirmation";
import { getCurrentUser } from "@/server/auth";

export const instant = false;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return <Suspense fallback={null}><AuthenticatedLayout>{children}</AuthenticatedLayout></Suspense>;
}

async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <DeleteConfirmationProvider key={`${user.readOnly ? "preview" : "session"}:${user.id}`}>
      <div className="flex h-full">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {user.readOnly && <UserPreviewBanner name={user.name} />}
          {user.dummySession && <DummySessionBanner name={user.name} access={ACCESS_META[user.access].label} />}
          {children}
        </main>
        <Suspense fallback={null}>
          <GlobalOverlays />
        </Suspense>
      </div>
    </DeleteConfirmationProvider>
  );
}
