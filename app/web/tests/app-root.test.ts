import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { APP_WEB_PACKAGE_NAME, findAppWebRoot } from "@/lib/db/app-root";
import { resolveDatabasePath } from "@/lib/db/connection";

const webRoot = path.resolve("/srv/meals/app/web");

// Fake file system: only the app/web folder and an unrelated parent have a package.json.
function fakeReader(folder: string): string | undefined {
  if (folder === webRoot) return APP_WEB_PACKAGE_NAME;
  if (folder === path.resolve("/srv/meals")) return "other-package";
  return undefined;
}

function urlOf(file: string): string {
  return pathToFileURL(path.resolve(file)).href;
}

describe("database path root", () => {
  it("F1.AC1 app root is found from a module in the source tree", () => {
    const url = urlOf("/srv/meals/app/web/src/lib/db/app-root.ts");

    expect(findAppWebRoot(url, fakeReader)).toBe(webRoot);
  });

  it("F1.AC1 app root is the same from the bundled server output under .next", () => {
    const url = urlOf("/srv/meals/app/web/.next/server/chunks/ssr/app-root.js");

    expect(findAppWebRoot(url, fakeReader)).toBe(webRoot);
  });

  it("F1.AC1 every entry point resolves the same default database file as the migrate script", () => {
    const fromSource = findAppWebRoot(urlOf("/srv/meals/app/web/src/app/login/actions.ts"), fakeReader);
    const fromBundle = findAppWebRoot(urlOf("/srv/meals/app/web/.next/server/app/login/page.js"), fakeReader);
    const fromScript = findAppWebRoot(urlOf("/srv/meals/app/web/scripts/migrate.ts"), fakeReader);
    const expected = path.resolve("/srv/meals/app/web/data/app.sqlite");

    for (const root of [fromSource, fromBundle, fromScript]) {
      expect(resolveDatabasePath({ NODE_ENV: "test" }, root)).toBe(expected);
    }
  });

  it("F1.AC1 app root lookup fails loudly when no app/web folder is above the module", () => {
    const url = urlOf("/elsewhere/deep/module.js");

    expect(() => findAppWebRoot(url, fakeReader)).toThrow(/Could not find the meal-planner-web folder/);
  });
});
