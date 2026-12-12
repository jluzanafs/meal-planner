"use server";

// Server Action for Log out (F1.R3, F1.AC7). It ends the session on the server,
// clears the session cookie with the options from session-cookie.ts, and
// redirects to the login page with the logged-out message. A Server Action is a
// public entry point; the session is ended only for the token in the cookie.
// Only async functions may be exported from a "use server" file.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clearedSessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { createSqliteAuthStore } from "@/lib/auth/sqlite-store";
import { logger } from "@/lib/logger";
import { endSession } from "./household-load";
import { getDatabase } from "./session-context";

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  endSession(token, {
    store: createSqliteAuthStore(getDatabase()),
    logger,
  });
  cookieStore.set(SESSION_COOKIE_NAME, "", clearedSessionCookieOptions());

  // Outside any try block: redirect() works by throwing.
  redirect("/login?status=logged-out");
}
