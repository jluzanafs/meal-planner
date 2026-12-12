// The session cookie's name and options (F1.R2, F1.R3, F1.AC5). Every place
// that sets or clears the cookie takes its options from here, so the flags
// are defined once and the tests can check them.

import { SESSION_LIFETIME_DAYS } from "@/lib/auth/rules";

export const SESSION_COOKIE_NAME = "session";

const SECONDS_PER_DAY = 24 * 60 * 60;

export type SessionCookieOptions = {
  httpOnly: true;
  secure: true;
  sameSite: "lax";
  path: "/";
  maxAge: number;
};

// Options for setting the session cookie: httpOnly, secure, lasts 30 days.
export function sessionCookieOptions(): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_LIFETIME_DAYS * SECONDS_PER_DAY,
  };
}

// Options for clearing the session cookie: the same flags with max age zero.
export function clearedSessionCookieOptions(): SessionCookieOptions {
  return { ...sessionCookieOptions(), maxAge: 0 };
}
