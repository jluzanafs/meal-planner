// Logout use case (F1.R3, F1.AC7). It deletes the session that the token's hash
// identifies, so the old token no longer resolves. The entry point clears the
// cookie with the options from session-cookie.ts. Dependencies are arguments.

import type { AuthLogger } from "@/lib/auth/ports";
import type { SessionStore } from "@/lib/auth/session";
import { hashSessionToken } from "@/lib/auth/token";

export type LogoutDependencies = {
  store: Pick<SessionStore, "deleteSessionByTokenHash">;
  logger: AuthLogger;
};

export function logoutSession(token: string, deps: LogoutDependencies): void {
  deps.store.deleteSessionByTokenHash(hashSessionToken(token));
  deps.logger.info({ event: "auth.logout.succeeded" }, "logged out");
}
