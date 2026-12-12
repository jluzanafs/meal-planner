import path from "node:path";
import { fileURLToPath } from "node:url";

// This file is app/web/src/lib/db/app-root.ts, so app/web is three folders up.
const FOLDERS_UP_TO_APP_WEB = 3;

// Finds the app/web folder from the location of a module file, not from the
// working directory, so every entry point opens the same database file as
// scripts/migrate.ts does.
export function appWebRootFromModuleUrl(moduleUrl: string): string {
  const folder = path.dirname(fileURLToPath(moduleUrl));
  return path.resolve(folder, ...Array<string>(FOLDERS_UP_TO_APP_WEB).fill(".."));
}

export const APP_WEB_ROOT = appWebRootFromModuleUrl(import.meta.url);
