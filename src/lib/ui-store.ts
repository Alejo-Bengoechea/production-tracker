"use client";

import { useSyncExternalStore } from "react";

/** Estado global mínimo de la UI (diálogos globales) sin necesidad de contextos. */
export interface CreateDefaults {
  programId?: string;
  projectId?: string;
  statusId?: string;
  dueDate?: string;
  priority?: string;
}

interface UiState {
  createOpen: boolean;
  /** Cambia en cada apertura: permite reiniciar el formulario sin efectos. */
  createNonce: number;
  createDefaults: CreateDefaults;
  paletteOpen: boolean;
}

const initial: UiState = { createOpen: false, createNonce: 0, createDefaults: {}, paletteOpen: false };
let state = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const ui = {
  openCreate: (defaults: CreateDefaults = {}) =>
    set({ createOpen: true, createDefaults: defaults, createNonce: state.createNonce + 1 }),
  closeCreate: () => set({ createOpen: false }),
  setPalette: (open: boolean) => set({ paletteOpen: open }),
  togglePalette: () => set({ paletteOpen: !state.paletteOpen }),
};

export function useUi<T>(selector: (s: UiState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(initial),
  );
}
