// Logout use case (F1.R3, F1.AC7, F1.AC14). It deletes the session that the token's hash
// identifies, so the old token no longer resolves. When the store cannot delete the
// session, nothing is cleared: the session stays, the cookie is kept, and the
// form-level error is returned. The entry point clears the cookie with the options
// from session-cookie.ts only when clearCookie is true. Dependencies are arguments.

import { SERVER_ERROR } from "@/lib/messages";
import type { AuthLogger } from "@/lib/auth/ports";
import type { SessionStore } from "@/lib/auth/session";
import { hashSessionToken } from "@/lib/auth/token";

export type LogoutDependencies = {
  store: Pick<SessionStore, "deleteSessionByTokenHash">;
  logger: AuthLogger;
};

// The form-level error shown when the session cannot be ended (F1.AC14).
export type LogoutFailure = {
  message: string;
};

export type LogoutOutcome =
  | { ok: true; clearCookie: true }
  | ({ ok: false; clearCookie: false } & LogoutFailure);

// Ends the session for the token, if there is one. With no token there is no
// session to end, so the outcome is a success and the caller clears the cookie.
// A store error is logged (event and error name only, never the token) and
// returned as the form-level error; the session and the cookie are kept.
export function logoutSession(
  token: string | undefined,
  deps: LogoutDependencies,
): LogoutOutcome {
  if (token === undefined || token === "") {
    return { ok: true, clearCookie: true };
  }

  try {
    deps.store.deleteSessionByTokenHash(hashSessionToken(token));
  } catch (error) {
    deps.logger.info(
      { event: "auth.logout.failed", errorName: error instanceof Error ? error.name : "unknown" },
      "logout failed",
    );
    return { ok: false, clearCookie: false, message: SERVER_ERROR };
  }

  deps.logger.info({ event: "auth.logout.succeeded" }, "logged out");
  return { ok: true, clearCookie: true };
}
