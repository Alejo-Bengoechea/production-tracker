import { ListTodo } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Tareas" };

export default function TasksPage() {
  return <PageHeader title="Tareas" icon={ListTodo} />;
}
