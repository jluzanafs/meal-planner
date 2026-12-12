import { describe, expect, it } from "vitest";
import type { SessionRow } from "@/lib/auth/ports";
import { sessionExpiresAt } from "@/lib/auth/rules";
import {
  guardProtectedPage,
  loginRedirectUrl,
  postLoginDestination,
  type GuardDependencies,
} from "@/lib/auth/guard";
import { lookupSession, type SessionLookupRow, type SessionStore } from "@/lib/auth/session";
import { hashSessionToken } from "@/lib/auth/token";
import {
  findSignedInHousehold,
  HOUSEHOLD_PAGES,
  type HouseholdRow,
  type HouseholdStore,
} from "@/lib/household/household-store";

// Fixed instants and token bytes. No real clock or randomness is read.
const FIXED_NOW = new Date("2026-12-13T09:30:00.000Z");
const LIVE_TOKEN = "live-session-token";
const EXPIRED_TOKEN = "expired-session-token";

type StoredSession = SessionRow & { householdId: string };

// In-memory session store. Keeps the session rows and the deletions made.
class FakeSessionStore implements SessionStore {
  sessions: StoredSession[] = [];
  deletedIds: string[] = [];

  findSessionByTokenHash(tokenHash: string): SessionLookupRow | null {
    const session = this.sessions.find((row) => row.tokenHash === tokenHash);
    if (session === undefined) {
      return null;
    }
    return { id: session.id, householdId: session.householdId, expiresAt: session.expiresAt };
  }

  deleteSession(id: string): void {
    this.deletedIds.push(id);
    this.sessions = this.sessions.filter((row) => row.id !== id);
  }

  deleteSessionByTokenHash(tokenHash: string): void {
    this.sessions = this.sessions.filter((row) => row.tokenHash !== tokenHash);
  }
}

// In-memory household store. Records every id it is asked for.
class FakeHouseholdStore implements HouseholdStore {
  rows: HouseholdRow[];
  requestedIds: string[] = [];

  constructor(rows: HouseholdRow[]) {
    this.rows = rows;
  }

  findHouseholdById(householdId: string): HouseholdRow | null {
    this.requestedIds.push(householdId);
    return this.rows.find((row) => row.id === householdId) ?? null;
  }
}

function sessionFor(
  id: string,
  token: string,
  householdId: string,
  expiresAt: Date,
): StoredSession {
  return {
    id,
    accountId: `account-${householdId}`,
    tokenHash: hashSessionToken(token),
    createdAt: new Date(expiresAt.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(),
    expiresAt: expiresAt.toISOString(),
    householdId,
  };
}

function depsWith(store: FakeSessionStore): GuardDependencies {
  return { store, clock: () => FIXED_NOW };
}

describe("guard", () => {
  it("F1.AC8 logged-out visit redirects to login with the page remembered", () => {
    const store = new FakeSessionStore();

    const noCookie = guardProtectedPage(
      { sessionToken: undefined, requestedPath: "/" },
      depsWith(store),
    );
    expect(noCookie.ok).toBe(false);
    if (noCookie.ok) {
      return;
    }
    const url = new URL(noCookie.redirectTo, "http://localhost");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/");
    expect(url.searchParams.get("reason")).toBe("protected");

    const unknownToken = guardProtectedPage(
      { sessionToken: "not-a-session", requestedPath: "/" },
      depsWith(store),
    );
    expect(unknownToken).toEqual({
      ok: false,
      redirectTo: loginRedirectUrl("/", "protected"),
    });
  });

  it("F1.AC8 logged-out visit keeps the requested path in next, encoded", () => {
    const store = new FakeSessionStore();

    const result = guardProtectedPage(
      { sessionToken: undefined, requestedPath: "/meals?week=2&x=a b" },
      depsWith(store),
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const url = new URL(result.redirectTo, "http://localhost");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/meals?week=2&x=a b");
    expect(url.searchParams.get("reason")).toBe("protected");
  });

  it("F1.AC8 expired session redirects with reason=expired and deletes the row", () => {
    const store = new FakeSessionStore();
    const expired = sessionFor("session-old", EXPIRED_TOKEN, "household-1", new Date(FIXED_NOW.getTime() - 1));
    store.sessions.push(expired);

    const result = guardProtectedPage(
      { sessionToken: EXPIRED_TOKEN, requestedPath: "/" },
      depsWith(store),
    );

    expect(result).toEqual({ ok: false, redirectTo: loginRedirectUrl("/", "expired") });
    expect(store.deletedIds).toEqual(["session-old"]);
    expect(store.sessions).toHaveLength(0);
  });

  it("F1.AC8 live session returns the household id and keeps the row", () => {
    const store = new FakeSessionStore();
    const live = sessionFor(
      "session-live",
      LIVE_TOKEN,
      "household-1",
      sessionExpiresAt(FIXED_NOW),
    );
    store.sessions.push(live);

    const result = guardProtectedPage(
      { sessionToken: LIVE_TOKEN, requestedPath: "/" },
      depsWith(store),
    );

    expect(result).toEqual({ ok: true, householdId: "household-1" });
    expect(store.deletedIds).toEqual([]);
  });

  it("F1.AC8 guard agrees with lookupSession on a live token", () => {
    const store = new FakeSessionStore();
    store.sessions.push(
      sessionFor("session-live", LIVE_TOKEN, "household-1", sessionExpiresAt(FIXED_NOW)),
    );

    const guarded = guardProtectedPage(
      { sessionToken: LIVE_TOKEN, requestedPath: "/" },
      depsWith(store),
    );
    const looked = lookupSession(LIVE_TOKEN, { store, clock: () => FIXED_NOW });

    expect(guarded).toEqual({ ok: true, householdId: looked });
  });

  it("F1.AC8 after login returns to an allowed page, otherwise to /", () => {
    const allowed = ["/", "/meals"];

    expect(postLoginDestination("/meals", allowed)).toBe("/meals");
    expect(postLoginDestination("/", HOUSEHOLD_PAGES)).toBe("/");

    // Not in the household's page list: goes to /.
    expect(postLoginDestination("/settings", allowed)).toBe("/");
    expect(postLoginDestination("/meals", HOUSEHOLD_PAGES)).toBe("/");

    // Not a relative in-app path: goes to /.
    expect(postLoginDestination("https://example.com/meals", allowed)).toBe("/");
    expect(postLoginDestination("//example.com/meals", allowed)).toBe("/");
    expect(postLoginDestination("/\\example.com", allowed)).toBe("/");

    // No remembered page: goes to /.
    expect(postLoginDestination(null, allowed)).toBe("/");
    expect(postLoginDestination(undefined, allowed)).toBe("/");
    expect(postLoginDestination("", allowed)).toBe("/");
  });

  it("F1.AC12 household lookup is called with the signed-in household id only", () => {
    const store = new FakeSessionStore();
    store.sessions.push(
      sessionFor("session-a", LIVE_TOKEN, "household-a", sessionExpiresAt(FIXED_NOW)),
    );
    const households = new FakeHouseholdStore([
      { id: "household-a", name: "Ana's home", createdAt: "2026-12-01T10:00:00.000Z" },
      { id: "household-b", name: "Other home", createdAt: "2026-12-02T10:00:00.000Z" },
    ]);

    const session = guardProtectedPage(
      { sessionToken: LIVE_TOKEN, requestedPath: "/" },
      depsWith(store),
    );
    expect(session.ok).toBe(true);
    if (!session.ok) {
      return;
    }

    const household = findSignedInHousehold(session, households);

    expect(households.requestedIds).toEqual(["household-a"]);
    expect(household?.id).toBe("household-a");
    expect(household?.name).toBe("Ana's home");
  });

  it("F1.AC12 household lookup returns nothing for an id that is not the session's", () => {
    const households = new FakeHouseholdStore([
      { id: "household-b", name: "Other home", createdAt: "2026-12-02T10:00:00.000Z" },
    ]);

    const household = findSignedInHousehold({ householdId: "household-a" }, households);

    expect(households.requestedIds).toEqual(["household-a"]);
    expect(household).toBeNull();
  });
});
