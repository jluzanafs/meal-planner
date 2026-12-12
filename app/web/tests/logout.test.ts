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
