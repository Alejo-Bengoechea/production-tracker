import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DATABASE_URL = process.env.DATABASE_URL ?? "file:data/learnops.db";

if (DATABASE_URL.startsWith("file:")) {
  mkdirSync(dirname(DATABASE_URL.slice("file:".length)), { recursive: true });
}

type DB = LibSQLDatabase<typeof schema>;

// En desarrollo, Next recarga módulos: reutilizamos la conexión entre recargas.
const globalForDb = globalThis as unknown as { __libsql?: Client; __db?: DB };

const client = globalForDb.__libsql ?? createClient({ url: DATABASE_URL });
export const db: DB = globalForDb.__db ?? drizzle({ client, schema });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__libsql = client;
  globalForDb.__db = db;
}

export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Executor = DB | Tx;

export { schema };
