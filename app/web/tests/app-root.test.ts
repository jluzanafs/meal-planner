import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { appWebRootFromModuleUrl } from "@/lib/db/app-root";
import { resolveDatabasePath } from "@/lib/db/connection";

describe("database path root", () => {
  it("F1.AC1 app root comes from the module location, not the working directory", () => {
    const moduleFile = path.resolve("/srv/meals/app/web/src/lib/db/app-root.ts");
    const root = appWebRootFromModuleUrl(pathToFileURL(moduleFile).href);

    expect(root).toBe(path.resolve("/srv/meals/app/web"));
  });

  it("F1.AC1 every entry point resolves the same default database file as the migrate script", () => {
    const moduleFile = path.resolve("/srv/meals/app/web/src/lib/db/app-root.ts");
    const root = appWebRootFromModuleUrl(pathToFileURL(moduleFile).href);

    expect(resolveDatabasePath({ NODE_ENV: "test" }, root)).toBe(
      path.resolve("/srv/meals/app/web/data/app.sqlite"),
    );
  });
});
