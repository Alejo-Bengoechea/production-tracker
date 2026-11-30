import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkspaceProjectsManager } from "@/components/settings/workspace-projects-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { workspaceProjects } from "@/db/schema";
import { canWrite, getCurrentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Proyectos Workspace · Configuración" };

export default function WorkspaceProjectsPage() {
  return <Suspense fallback={<Skeleton className="h-64" />}><Content /></Suspense>;
}

async function Content() {
  const [user, projects] = await Promise.all([
    getCurrentUser(),
    db.select().from(workspaceProjects).orderBy(asc(workspaceProjects.code)),
  ]);
  return <WorkspaceProjectsManager codes={projects.map(({ code }) => code)} canEdit={canWrite(user, "manager")} />;
}
