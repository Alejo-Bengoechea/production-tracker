import { Suspense } from "react";
import { redirect } from "next/navigation";
import { DummySessionBanner, UserPreviewBanner } from "@/components/layout/user-preview";
import { getSession } from "@/server/auth";

export default function SimulationPage() {
  return <Suspense fallback={null}><UnavailablePreview /></Suspense>;
}

async function UnavailablePreview() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.dummy) return <main className="mx-auto max-w-2xl p-6"><DummySessionBanner /></main>;
  if (!session.preview) redirect("/");
  return <main className="mx-auto max-w-2xl p-6"><UserPreviewBanner name={session.user?.name} /></main>;
}
