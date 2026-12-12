import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const APP_WEB_PACKAGE_NAME = "meal-planner-web";

// Returns the name in the package.json inside a folder, or undefined when the
// folder has no readable package.json.
export type ReadPackageName = (folder: string) => string | undefined;

// Walks up from the folder holding a module file until it finds the folder
// whose package.json is app/web's. It works the same from src/ and from the
// bundled server output under .next/, and it never uses the working directory.
// Throws when no folder matches, so a wrong database path is never used.
export function findAppWebRoot(
  moduleUrl: string,
  readPackageName: ReadPackageName,
  toPath: (url: string) => string = fileURLToPath,
): string {
  let folder = path.dirname(toPath(moduleUrl));
  for (;;) {
    if (readPackageName(folder) === APP_WEB_PACKAGE_NAME) {
      return folder;
    }
    const parent = path.dirname(folder);
    if (parent === folder) {
      throw new Error(
        `Could not find the ${APP_WEB_PACKAGE_NAME} folder above ${moduleUrl}`,
      );
    }
    folder = parent;
  }
}

function readPackageNameFromDisk(folder: string): string | undefined {
  let text: string;
  try {
    text = readFileSync(path.join(folder, "package.json"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed === "object" && parsed !== null && "name" in parsed) {
    const name = (parsed as { name: unknown }).name;
    return typeof name === "string" ? name : undefined;
  }
  return undefined;
}

let cachedRoot: string | undefined;

// The app/web folder, found from this module's own location. Every entry point
// and scripts/migrate.ts call this, so they all use the same database file.
export function getAppWebRoot(): string {
  cachedRoot ??= findAppWebRoot(import.meta.url, readPackageNameFromDisk);
  return cachedRoot;
}
