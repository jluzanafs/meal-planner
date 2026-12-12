// Plain logic for the protected home page and for Log out (F1.R3, F1.R4, F1.R6,
// F1.AC7, F1.AC8, F1.AC12). No Next.js, cookie or database imports here: the
// session store, household store, clock and logger are passed in, so the unit
// tests use fakes. The entry points (layout, page and Server Action) read the
// cookie, call these, and map the result to a redirect or to the page.

import { guardProtectedPage, type GuardInput } from "@/lib/auth/guard";
import type { AuthLogger, Clock } from "@/lib/auth/ports";
import { logoutSession } from "@/lib/auth/logout";
import type { SessionStore } from "@/lib/auth/session";
import {
  findSignedInHousehold,
  type HouseholdRow,
  type HouseholdStore,
} from "@/lib/household/household-store";

export type HouseholdLoadDeps = {
  sessionStore: SessionStore;
  householdStore: HouseholdStore;
  clock: Clock;
};

export type HouseholdLoadOutcome =
  | { kind: "ok"; household: HouseholdRow }
  | { kind: "redirect"; redirectTo: string };

// Runs the protected-page guard, then looks up the signed-in household by the
// id from the session only. A logged-out visit gets a redirect to /login. A
// session whose household row is missing is an error: the error page shows it.
export function loadSignedInHousehold(
  input: GuardInput,
  deps: HouseholdLoadDeps,
): HouseholdLoadOutcome {
  const guard = guardProtectedPage(input, {
    store: deps.sessionStore,
    clock: deps.clock,
  });
  if (!guard.ok) {
    return { kind: "redirect", redirectTo: guard.redirectTo };
  }

  const household = findSignedInHousehold(guard, deps.householdStore);
  if (household === null) {
    throw new Error("signed-in session has no household row");
  }
  return { kind: "ok", household };
}

export type EndSessionDeps = {
  store: Pick<SessionStore, "deleteSessionByTokenHash">;
  logger: AuthLogger;
};

// Ends the session that the cookie's token identifies. With no cookie there is
// no session to end, so nothing is deleted. The caller clears the cookie.
export function endSession(token: string | undefined, deps: EndSessionDeps): void {
  if (token === undefined || token === "") {
    return;
  }
  logoutSession(token, deps);
}
