// Server wiring for the protected pages (F1.R4, F1.R6, F1.AC8, F1.AC12). It reads
// the session cookie, opens the SQLite file once per process, and runs the plain
// load in household-load.ts. The result is cached per request, so the layout and
// the page share one lookup. A logged-out visit is redirected to /login.

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type Database from "better-sqlite3";
import { createSqliteAuthStore } from "@/lib/auth/sqlite-store";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { getAppWebRoot } from "@/lib/db/app-root";
import { openDatabase, resolveDatabasePath } from "@/lib/db/connection";
import { createSqliteHouseholdStore } from "@/lib/household/sqlite-household-store";
import type { HouseholdRow } from "@/lib/household/household-store";
import { loadSignedInHousehold, type HouseholdLoadOutcome } from "./household-load";

// One connection per server process, opened on the first request that needs it,
// so that importing this module (for example during the build) opens no file.
let database: Database.Database | undefined;

export function getDatabase(): Database.Database {
  if (database === undefined) {
    database = openDatabase(resolveDatabasePath(process.env, getAppWebRoot()));
  }
  return database;
}

// The home page is the only protected page in F1, so the remembered page is "/".
const HOME_PATH = "/";

const loadForRequest = cache(async (): Promise<HouseholdLoadOutcome> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const db = getDatabase();
  return loadSignedInHousehold(
    { sessionToken: token, requestedPath: HOME_PATH },
    {
      sessionStore: createSqliteAuthStore(db),
      householdStore: createSqliteHouseholdStore(db),
      clock: () => new Date(),
    },
  );
});

// Returns the signed-in household, or redirects a logged-out visitor to /login.
// redirect() throws, so nothing after it runs on that path.
export async function requireSignedInHousehold(): Promise<HouseholdRow> {
  const outcome = await loadForRequest();
  if (outcome.kind === "redirect") {
    redirect(outcome.redirectTo);
  }
  return outcome.household;
}
