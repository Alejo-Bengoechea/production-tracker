import { db, type Tx } from "@/db";

export const newId = () => crypto.randomUUID();

/**
 * SQLite admite un único escritor. Serializamos las transacciones de escritura del proceso
 * para evitar errores SQLITE_BUSY cuando llegan varias mutaciones a la vez.
 */
const globalForLock = globalThis as unknown as { __writeChain?: Promise<unknown> };

export function transact<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const previous = globalForLock.__writeChain ?? Promise.resolve();
  const run = previous.then(
    () => db.transaction(fn),
    () => db.transaction(fn),
  );
  globalForLock.__writeChain = run.catch(() => undefined);
  return run;
}

/** Error de dominio con mensaje apto para mostrar al usuario. */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}
