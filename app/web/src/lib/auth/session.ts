// Session lookup (F1.R3, F1.R4, F1.AC5, F1.AC7). It takes the raw token from
// the cookie, hashes it, and returns the household id of a live session. A
// missing or expired session gives null; an expired row is deleted. Pure
// logic over a store and a clock passed in as arguments.

import type { Clock } from "@/lib/auth/ports";
import { hashSessionToken } from "@/lib/auth/token";

export type SessionLookupRow = {
  id: string;
  householdId: string;
  expiresAt: string;
};

// The session queries the lookup and the logout use.
export interface SessionStore {
  findSessionByTokenHash(tokenHash: string): SessionLookupRow | null;
  deleteSession(id: string): void;
  deleteSessionByTokenHash(tokenHash: string): void;
}

export type SessionDependencies = {
  store: SessionStore;
  clock: Clock;
};

// Returns the household id for a live session, or null when the token has no
// session or the session has expired (the expired row is deleted).
export function lookupSession(token: string, deps: SessionDependencies): string | null {
  const row = deps.store.findSessionByTokenHash(hashSessionToken(token));
  if (row === null) {
    return null;
  }
  if (Date.parse(row.expiresAt) <= deps.clock().getTime()) {
    deps.store.deleteSession(row.id);
    return null;
  }
  return row.householdId;
}
