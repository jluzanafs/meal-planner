"use server";

// Server Action for the register form (F1.AC1, AC3, AC11). It wires the real
// dependencies (SQLite, scrypt, the clock, random ids and tokens, the pino
// logger), sets the httpOnly session cookie, and redirects. A server Action is a
// public entry point, so it checks the input through the register use case.
// Only async functions may be exported from a "use server" file.

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type Database from "better-sqlite3";
import { registerAccount, type RegisterDependencies } from "@/lib/auth/register";
import { createSqliteRegisterStore } from "@/lib/auth/sqlite-store";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/token";
import { sessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { getAppWebRoot } from "@/lib/db/app-root";
import { openDatabase, resolveDatabasePath } from "@/lib/db/connection";
import { logger } from "@/lib/logger";
import { submitRegisterForm } from "@/app/register/flow";
import type { RegisterFormState } from "@/app/register/form-state";

// One connection per server process, opened on the first registration so that
// importing this module (for example during the build) opens no file.
let database: Database.Database | undefined;

function getDatabase(): Database.Database {
  if (database === undefined) {
    database = openDatabase(resolveDatabasePath(process.env, getAppWebRoot()));
  }
  return database;
}

function buildRegisterDependencies(): RegisterDependencies {
  return {
    store: createSqliteRegisterStore(getDatabase()),
    clock: () => new Date(),
    hasher: (password) => hashPassword(password),
    logger,
    newId: () => randomUUID(),
    createToken: () => createSessionToken(),
  };
}

export async function registerAction(
  _previous: RegisterFormState,
  formData: FormData,
): Promise<RegisterFormState> {
  const outcome = await submitRegisterForm(formData, {
    register: (input) => registerAccount(input, buildRegisterDependencies()),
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
