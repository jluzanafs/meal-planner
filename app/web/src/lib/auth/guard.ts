// Protected-page guard and post-login destination (F1.R4, F1.R6, F1.AC8). The
// guard reads the session cookie's token, finds its live session, and returns
// the household id, or a redirect to /login. An expired session is deleted and
// gets reason=expired; a missing or unknown one gets reason=protected. Every
// dependency is an argument, so tests pass fakes and a fixed clock.

import { isSafeRedirect } from "@/lib/auth/rules";
import type { Clock } from "@/lib/auth/ports";
import type { SessionStore } from "@/lib/auth/session";
import { hashSessionToken } from "@/lib/auth/token";

export type GuardDependencies = {
  store: SessionStore;
  clock: Clock;
};

export type GuardInput = {
  // The raw token from the session cookie, or undefined when there is no cookie.
  sessionToken: string | undefined;
  // The page the person asked for, as a relative path (for example "/").
  requestedPath: string;
};

export type GuardSuccess = {
  ok: true;
  householdId: string;
};

export type GuardRedirect = {
  ok: false;
  redirectTo: string;
};

export type GuardResult = GuardSuccess | GuardRedirect;

export type LoginRedirectReason = "protected" | "expired";

// Builds /login?next=<path>&reason=<reason>. URLSearchParams encodes the path.
export function loginRedirectUrl(requestedPath: string, reason: LoginRedirectReason): string {
  const params = new URLSearchParams([
    ["next", requestedPath],
    ["reason", reason],
  ]);
  return `/login?${params.toString()}`;
}

// Returns the household id for a live session, or a redirect to /login.
export function guardProtectedPage(input: GuardInput, deps: GuardDependencies): GuardResult {
  const redirectTo = (reason: LoginRedirectReason): GuardRedirect => ({
    ok: false,
    redirectTo: loginRedirectUrl(input.requestedPath, reason),
  });

  if (input.sessionToken === undefined || input.sessionToken === "") {
    return redirectTo("protected");
  }

  const row = deps.store.findSessionByTokenHash(hashSessionToken(input.sessionToken));
  if (row === null) {
    return redirectTo("protected");
  }

  if (Date.parse(row.expiresAt) <= deps.clock().getTime()) {
    deps.store.deleteSession(row.id);
    return redirectTo("expired");
  }

  return { ok: true, householdId: row.householdId };
}

// After login: the remembered page is used only when the household's page list
// allows it. Anything else (no page, a full web address, a page not in the list)
// goes to "/".
export function postLoginDestination(
  next: string | null | undefined,
  householdPages: readonly string[],
): string {
  if (next === null || next === undefined) {
    return "/";
  }
  return isSafeRedirect(next, householdPages) ?? "/";
}
