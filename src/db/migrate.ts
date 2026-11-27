import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "./index";

async function main() {
  await db.run("PRAGMA journal_mode = WAL");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("✓ Migraciones aplicadas");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
