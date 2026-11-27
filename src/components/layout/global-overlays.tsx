import { CreateResourceDialog } from "@/components/resources/create-resource-dialog";
import { getCurrentUser, hasAccess } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";
import { requestToday } from "@/server/request";
import { CommandPalette, KeyboardShortcuts } from "./command-palette";

/** Diálogos globales (crear recurso, búsqueda ⌘K) y atajos de teclado. */
export async function GlobalOverlays() {
  const user = await getCurrentUser();
  const [lookups, today] = await Promise.all([getLookups(), requestToday()]);
  return (
    <>
      <CreateResourceDialog lookups={lookups} today={today} canCreate={hasAccess(user, "editor")} />
      <CommandPalette lookups={lookups} />
      <KeyboardShortcuts />
    </>
  );
}
