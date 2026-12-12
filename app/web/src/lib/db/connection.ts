import { mkdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// Used when DATABASE_PATH is not set. Relative to the app/web folder.
export const DEFAULT_DATABASE_PATH = path.join("data", "app.sqlite");

// DATABASE_PATH wins when set; a relative value is resolved from appWebRoot.
export function resolveDatabasePath(env: NodeJS.ProcessEnv, appWebRoot: string): string {
  const configured = env.DATABASE_PATH?.trim();
  return path.resolve(appWebRoot, configured ? configured : DEFAULT_DATABASE_PATH);
}

// Opens the SQLite file, creating its folder if needed, with foreign keys on
// (SQLite leaves them off unless each connection turns them on).
export function openDatabase(filePath: string): Database.Database {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new Database(filePath);
  db.pragma("foreign_keys = ON");
  return db;
}
