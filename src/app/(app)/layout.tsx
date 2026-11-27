import { Suspense } from "react";
import { GlobalOverlays } from "@/components/layout/global-overlays";
import { Sidebar } from "@/components/layout/sidebar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
      <Suspense fallback={null}>
        <GlobalOverlays />
      </Suspense>
    </div>
  );
}
