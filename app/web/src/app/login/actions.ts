"use server";

// Server Action for the log-in form (F1.AC5, AC6, AC11). It wires the real
// dependencies (SQLite, scrypt verify, the clock, random ids and tokens, the
// pino logger), sets the httpOnly session cookie, and redirects. A Server Action
// is a public entry point, so it checks the input through the login use case.
// Only async functions may be exported from a "use server" file.

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type Database from "better-sqlite3";
import { loginAccount, type LoginDependencies, type LoginInput, type LoginResult } from "@/lib/auth/login";
import { createSqliteAuthStore } from "@/lib/auth/sqlite-store";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/token";
import { sessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { getAppWebRoot } from "@/lib/db/app-root";
import { openDatabase, resolveDatabasePath } from "@/lib/db/connection";
import { logger } from "@/lib/logger";
import { submitLoginForm } from "@/app/login/flow";
import type { LoginFormState } from "@/app/login/form-state";

// One connection per server process, opened on the first log-in so that
// importing this module (for example during the build) opens no file.
let database: Database.Database | undefined;

function getDatabase(): Database.Database {
  if (database === undefined) {
    database = openDatabase(resolveDatabasePath(process.env, getAppWebRoot()));
  }
  return database;
}

function buildLoginDependencies(): LoginDependencies {
  return {
    store: createSqliteAuthStore(getDatabase()),
    verifyPassword,
    clock: () => new Date(),
    logger,
    newId: () => randomUUID(),
    createToken: () => createSessionToken(),
  };
}

export async function loginAction(
  _previous: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const outcome = await submitLoginForm(formData, {
    login: (input: LoginInput): Promise<LoginResult> =>
      loginAccount(input, buildLoginDependencies()),
    logger,
  });

  if (outcome.kind === "error") {
    return outcome.state;
  }

  // Outside any try block: redirect() works by throwing.
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, outcome.sessionToken, sessionCookieOptions());
  redirect(outcome.redirectTo);
}
