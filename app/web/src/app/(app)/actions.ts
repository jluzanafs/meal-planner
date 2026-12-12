"use server";

// Server Action for Log out (F1.R3, F1.AC7, F1.AC14). It ends the session on the server.
// On success it clears the session cookie with the options from session-cookie.ts and
// redirects to the login page with the logged-out message. When the session cannot be
// ended it keeps the session and the cookie, and returns the form-level error so the
// header can show it; the person stays on the page. A Server Action is a public entry
// point; the session is ended only for the token in the cookie.
// Only async functions may be exported from a "use server" file.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logoutSession, type LogoutFailure } from "@/lib/auth/logout";
import { clearedSessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { createSqliteAuthStore } from "@/lib/auth/sqlite-store";
import { logger } from "@/lib/logger";
import { getDatabase } from "./session-context";

export async function logoutAction(): Promise<LogoutFailure | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  const outcome = logoutSession(token, {
    store: createSqliteAuthStore(getDatabase()),
    logger,
  });

  if (!outcome.ok) {
    // The cookie is kept, so the person stays signed in and can press Log out again.
    return { message: outcome.message };
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", clearedSessionCookieOptions());

  // Outside any try block: redirect() works by throwing.
  redirect("/login?status=logged-out");
}
