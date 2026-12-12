import { describe, expect, it } from "vitest";
import type { AuthLogger, SessionRow } from "@/lib/auth/ports";
import {
  loginAccount,
  type AccountLookupRow,
  type LoginDependencies,
  type LoginStore,
} from "@/lib/auth/login";
import { logoutSession } from "@/lib/auth/logout";
import { lookupSession, type SessionLookupRow, type SessionStore } from "@/lib/auth/session";
import { clearedSessionCookieOptions } from "@/lib/auth/session-cookie";
import { createSessionToken, hashSessionToken } from "@/lib/auth/token";
import { SERVER_ERROR } from "@/lib/messages";

const FIXED_NOW = new Date("2026-12-13T09:30:00.000Z");
const PASSWORD = "correct horse battery";

type StoredAccount = AccountLookupRow & { email: string };

// Fake store for the login, logout and session queries. In memory only.
class FakeAuthStore implements LoginStore, SessionStore {
  accounts: StoredAccount[] = [];
  sessions: SessionRow[] = [];

  findAccountByEmail(email: string): AccountLookupRow | null {
    const account = this.accounts.find((row) => row.email === email);
    if (account === undefined) {
      return null;
    }
    return { id: account.id, householdId: account.householdId, passwordHash: account.passwordHash };
  }

  insertSession(row: SessionRow): void {
    this.sessions.push(row);
  }

  findSessionByTokenHash(tokenHash: string): SessionLookupRow | null {
    const session = this.sessions.find((row) => row.tokenHash === tokenHash);
    if (session === undefined) {
      return null;
    }
    const account = this.accounts.find((row) => row.id === session.accountId);
    if (account === undefined) {
      return null;
    }
    return { id: session.id, householdId: account.householdId, expiresAt: session.expiresAt };
  }

  deleteSession(id: string): void {
    this.sessions = this.sessions.filter((row) => row.id !== id);
  }

  deleteSessionByTokenHash(tokenHash: string): void {
    this.sessions = this.sessions.filter((row) => row.tokenHash !== tokenHash);
  }
}

// Fake logger. Keeps every call so tests can check what was logged.
class FakeLogger implements AuthLogger {
  calls: Array<{ fields: Record<string, unknown>; message: string }> = [];

  info(fields: Record<string, unknown>, message: string): void {
    this.calls.push({ fields, message });
  }

  output(): string {
    return JSON.stringify(this.calls);
  }
}

function seededStore(): FakeAuthStore {
  const store = new FakeAuthStore();
  store.accounts.push({
    id: "account-1",
    householdId: "household-1",
    email: "ana@example.com",
    passwordHash: `fake:${PASSWORD}`,
  });
  return store;
}

// Logs in through the real login use case so the test has a live session token.
async function logInAndGetToken(store: FakeAuthStore, token: string): Promise<string> {
  const deps: LoginDependencies = {
    store,
    verifyPassword: async (password, stored) => stored === `fake:${password}`,
    clock: () => FIXED_NOW,
    logger: new FakeLogger(),
    newId: () => `session-${store.sessions.length + 1}`,
    createToken: () => token,
  };
  const result = await loginAccount({ email: "ana@example.com", password: PASSWORD }, deps);
  if (!result.ok) {
    throw new Error("expected login to succeed");
  }
  return result.sessionToken;
}

describe("logoutSession", () => {
  it("F1.AC7 logout deletes the session so the old token no longer resolves", async () => {
    const store = seededStore();
    const token = await logInAndGetToken(store, createSessionToken(() => Buffer.alloc(32, 4)));
    const clock = () => FIXED_NOW;
    expect(lookupSession(token, { store, clock })).toBe("household-1");

    logoutSession(token, { store, logger: new FakeLogger() });

    expect(store.sessions).toHaveLength(0);
    expect(lookupSession(token, { store, clock })).toBeNull();
  });

  it("F1.AC7 logout deletes only the session of the token it is given", async () => {
    const store = seededStore();
    const tokenA = await logInAndGetToken(store, createSessionToken(() => Buffer.alloc(32, 5)));
    const tokenB = await logInAndGetToken(store, createSessionToken(() => Buffer.alloc(32, 6)));

    logoutSession(tokenA, { store, logger: new FakeLogger() });

    expect(store.sessions.map((row) => row.tokenHash)).toEqual([hashSessionToken(tokenB)]);
    expect(lookupSession(tokenB, { store, clock: () => FIXED_NOW })).toBe("household-1");
  });

  it("F1.AC7 logout with a token that has no session changes nothing and does not throw", () => {
    const store = seededStore();

    expect(() =>
      logoutSession(createSessionToken(() => Buffer.alloc(32, 8)), { store, logger: new FakeLogger() }),
    ).not.toThrow();
    expect(store.sessions).toHaveLength(0);
  });

  it("F1.AC7 logout logs the event with no token", async () => {
    const store = seededStore();
    const token = await logInAndGetToken(store, createSessionToken(() => Buffer.alloc(32, 7)));
    const logger = new FakeLogger();

    logoutSession(token, { store, logger });

    expect(logger.calls).toEqual([{ fields: { event: "auth.logout.succeeded" }, message: "logged out" }]);
    expect(logger.output()).not.toContain(token);
    expect(logger.output()).not.toContain(hashSessionToken(token));
  });

  it("F1.AC7 cleared cookie keeps the session flags and has max age zero", () => {
    expect(clearedSessionCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  });
});

// A store whose delete always fails, as when the database cannot be written.
const failingDeleteStore = {
  deleteSessionByTokenHash(): void {
    throw new Error("database is locked");
  },
};

describe("logoutSession failure path", () => {
  it("F1.AC14 logout that fails keeps the session and the cookie", async () => {
    const store = seededStore();
    const token = await logInAndGetToken(store, createSessionToken(() => Buffer.alloc(32, 9)));
    const logger = new FakeLogger();

    const outcome = logoutSession(token, { store: failingDeleteStore, logger });

    // The session row is still there and the token still resolves on the server.
    expect(store.sessions).toHaveLength(1);
    expect(lookupSession(token, { store, clock: () => FIXED_NOW })).toBe("household-1");
    // The cookie is kept: the outcome does not ask for it to be cleared.
    expect(outcome).toEqual({ ok: false, clearCookie: false, message: SERVER_ERROR });
    // The failure is logged with no token.
    expect(logger.calls).toEqual([
      { fields: { event: "auth.logout.failed", errorName: "Error" }, message: "logout failed" },
    ]);
    expect(logger.output()).not.toContain(token);
  });

  it("F1.AC14 a second logout after a failure can succeed", async () => {
    const store = seededStore();
    const token = await logInAndGetToken(store, createSessionToken(() => Buffer.alloc(32, 10)));
    const logger = new FakeLogger();

    const first = logoutSession(token, { store: failingDeleteStore, logger });
    const second = logoutSession(token, { store, logger });

    expect(first.ok).toBe(false);
    expect(second).toEqual({ ok: true, clearCookie: true });
    expect(store.sessions).toHaveLength(0);
    expect(lookupSession(token, { store, clock: () => FIXED_NOW })).toBeNull();
  });

  it("F1.AC7 logout with no token is a success that clears the cookie", () => {
    const store = seededStore();

    expect(logoutSession(undefined, { store, logger: new FakeLogger() })).toEqual({
      ok: true,
      clearCookie: true,
    });
    expect(logoutSession("", { store, logger: new FakeLogger() })).toEqual({
      ok: true,
      clearCookie: true,
    });
  });
});
