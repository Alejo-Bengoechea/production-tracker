import { CreateResourceDialog } from "@/components/resources/create-resource-dialog";
import { getCurrentUser, canWrite } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";
import { CommandPalette, KeyboardShortcuts } from "./command-palette";

/** Diálogos globales (crear recurso, búsqueda ⌘K) y atajos de teclado. */
export async function GlobalOverlays() {
  const user = await getCurrentUser();
  const lookups = await getLookups();
  return (
    <>
      {!user.readOnly && <CreateResourceDialog lookups={lookups} canCreate={canWrite(user, "manager")} />}
      <CommandPalette lookups={lookups} readOnly={user.readOnly} />
      <KeyboardShortcuts />
    </>
  );
}
