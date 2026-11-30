"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

type Request = { title: string; action: (() => void) | null; description?: string };
const DeleteConfirmation = createContext<(title: string, action: Request["action"], description?: string) => void>(() => {
  throw new Error("Falta el proveedor de confirmación de eliminación.");
});

export function useDeleteConfirmation() {
  return useContext(DeleteConfirmation);
}

export function DeleteConfirmationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  return (
    <DeleteConfirmation.Provider value={(title, action, description) => setRequest({ title, action, description })}>
      {children}
      <AlertDialog open={!!request} onOpenChange={(open) => !open && setRequest(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{request?.title}</AlertDialogTitle>
            <AlertDialogDescription>{request?.description ?? "Esta acción no se puede deshacer."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{request?.action ? "Cancelar" : "Cerrar"}</AlertDialogCancel>
            {request?.action && <AlertDialogAction variant="destructive" onClick={() => request.action?.()}>Eliminar</AlertDialogAction>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DeleteConfirmation.Provider>
  );
}
