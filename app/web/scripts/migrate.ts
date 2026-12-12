// Applies the database migrations. Run with: npm run db:migrate --prefix app/web
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyMigrations, loadMigrations } from "../src/lib/db/migrations";
import { openDatabase, resolveDatabasePath } from "../src/lib/db/connection";
import { logger } from "../src/lib/logger";

const appWebRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(appWebRoot, "db", "migrations");

function main(): void {
  const databasePath = resolveDatabasePath(process.env, appWebRoot);
  const db = openDatabase(databasePath);
  try {
    const migrations = loadMigrations({
      listFiles: () => readdirSync(migrationsDir),
      readFile: (name) => readFileSync(path.join(migrationsDir, name), "utf8"),
    });
    const applied = applyMigrations(db, migrations, () => new Date());
    for (const name of applied) {
      logger.info({ event: "db.migration.applied", migration: name });
    }
    logger.info({ event: "db.migrate.done", appliedCount: applied.length });
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  logger.error({ event: "db.migrate.failed", err: error });
  process.exitCode = 1;
}
