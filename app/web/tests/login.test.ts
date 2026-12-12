import { describe, expect, it } from "vitest";
import type { AuthLogger, SessionRow } from "@/lib/auth/ports";
import {
  DUMMY_PASSWORD_HASH,
  loginAccount,
  type AccountLookupRow,
  type LoginDependencies,
  type LoginStore,
} from "@/lib/auth/login";
import { lookupSession, type SessionLookupRow, type SessionStore } from "@/lib/auth/session";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/auth/session-cookie";
import { createSessionToken, hashSessionToken } from "@/lib/auth/token";
import { EMAIL_REQUIRED, LOGIN_FAILED, LOGIN_PASSWORD_REQUIRED } from "@/lib/messages";

// Fixed instants. The tests never read the real clock.
const FIXED_NOW = new Date("2026-12-13T09:30:00.000Z");
const THIRTY_DAYS_LATER = new Date("2027-01-12T09:30:00.000Z");
const ONE_DAY_LATER = new Date("2026-12-14T09:30:00.000Z");

const PASSWORD = "correct horse battery";
const RAW_TOKEN_BYTES = Buffer.alloc(32, 9);
const RAW_TOKEN = createSessionToken(() => RAW_TOKEN_BYTES);

type StoredAccount = AccountLookupRow & { email: string };

// Fake store for the login and session queries. It keeps accounts and sessions
// in memory and never touches a database.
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

// Fake verifier: a stored value "fake:<password>" matches that password. It
// records each stored value it was asked to check against.
function makeVerifier(): {
  verify: LoginDependencies["verifyPassword"];
  checkedAgainst: string[];
} {
  const checkedAgainst: string[] = [];
  const verify: LoginDependencies["verifyPassword"] = async (password, stored) => {
    checkedAgainst.push(stored);
    return stored === `fake:${password}`;
  };
  return { verify, checkedAgainst };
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

function makeDeps(store: FakeAuthStore = seededStore()): {
  deps: LoginDependencies;
  store: FakeAuthStore;
  logger: FakeLogger;
  checkedAgainst: string[];
} {
  const logger = new FakeLogger();
  const { verify, checkedAgainst } = makeVerifier();
  let counter = 0;
  const deps: LoginDependencies = {
    store,
    verifyPassword: verify,
    clock: () => FIXED_NOW,
    logger,
    newId: () => {
      counter += 1;
      return `session-${counter}`;
    },
    createToken: () => RAW_TOKEN,
  };
  return { deps, store, logger, checkedAgainst };
}

describe("loginAccount", () => {
  it("F1.AC5 login creates a session that expires 30 days later", async () => {
    const { deps, store } = makeDeps();

    const result = await loginAccount({ email: "ana@example.com", password: PASSWORD }, deps);

    expect(result).toEqual({ ok: true, householdId: "household-1", sessionToken: RAW_TOKEN });
    expect(store.sessions).toHaveLength(1);
    const [session] = store.sessions;
    expect(session.accountId).toBe("account-1");
    expect(session.createdAt).toBe(FIXED_NOW.toISOString());
    expect(session.expiresAt).toBe(THIRTY_DAYS_LATER.toISOString());
    expect(session.tokenHash).toBe(hashSessionToken(RAW_TOKEN));
    expect(session.tokenHash).not.toBe(RAW_TOKEN);
  });

  it("F1.AC5 session cookie is httpOnly and secure", () => {
    expect(SESSION_COOKIE_NAME).toBe("session");
    expect(sessionCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  });

  it("F1.AC5 session lookup returns the household while the session is live", async () => {
    const { deps, store } = makeDeps();
    await loginAccount({ email: "ana@example.com", password: PASSWORD }, deps);

    const householdId = lookupSession(RAW_TOKEN, { store, clock: () => ONE_DAY_LATER });

    expect(householdId).toBe("household-1");
  });

  it("F1.AC5 session lookup returns nothing after 30 days and deletes the expired row", async () => {
    const { deps, store } = makeDeps();
    await loginAccount({ email: "ana@example.com", password: PASSWORD }, deps);

    const householdId = lookupSession(RAW_TOKEN, { store, clock: () => THIRTY_DAYS_LATER });

    expect(householdId).toBeNull();
    expect(store.sessions).toHaveLength(0);
  });

  it("F1.AC6 login matches the email in any case and with spaces around it", async () => {
    const { deps, store } = makeDeps();

    const result = await loginAccount({ email: "  ANA@Example.com ", password: PASSWORD }, deps);

    expect(result.ok).toBe(true);
    expect(store.sessions).toHaveLength(1);
  });

  it("F1.AC6 wrong password or unknown email creates no session", async () => {
    const wrongPassword = makeDeps();
    const wrongResult = await loginAccount({ email: "ana@example.com", password: "wrong password" }, wrongPassword.deps);

    const unknownEmail = makeDeps();
    const unknownResult = await loginAccount({ email: "nobody@example.com", password: PASSWORD }, unknownEmail.deps);

    for (const result of [wrongResult, unknownResult]) {
      expect(result).toEqual({ ok: false, message: LOGIN_FAILED });
    }
    expect(wrongPassword.store.sessions).toHaveLength(0);
    expect(unknownEmail.store.sessions).toHaveLength(0);
  });

  it("F1.AC6 unknown email still checks the password against the dummy hash", async () => {
    const { deps, checkedAgainst } = makeDeps();

    await loginAccount({ email: "nobody@example.com", password: PASSWORD }, deps);

    expect(checkedAgainst).toEqual([DUMMY_PASSWORD_HASH]);
  });

  it("F1.AC6 the dummy hash has the production scrypt cost and never matches a password", async () => {
    expect(DUMMY_PASSWORD_HASH.split("$")).toHaveLength(6);
    expect(DUMMY_PASSWORD_HASH.startsWith("scrypt$32768$8$1$")).toBe(true);
    const { deps } = makeDeps();
    const result = await loginAccount({ email: "nobody@example.com", password: "fake:" }, deps);
    expect(result.ok).toBe(false);
  });

  it("F1.AC6 blank email or password returns its field message and checks nothing", async () => {
    const { deps, store, checkedAgainst } = makeDeps();

    expect(await loginAccount({ email: "   ", password: PASSWORD }, deps)).toEqual({
      ok: false,
      field: "email",
      message: EMAIL_REQUIRED,
    });
    expect(await loginAccount({ email: "ana@example.com", password: "   " }, deps)).toEqual({
      ok: false,
      field: "password",
      message: LOGIN_PASSWORD_REQUIRED,
    });
    expect(checkedAgainst).toHaveLength(0);
    expect(store.sessions).toHaveLength(0);
  });

  it("F1.AC13 login logs no password, session token or email", async () => {
    const { deps, logger } = makeDeps();

    await loginAccount({ email: "ana@example.com", password: PASSWORD }, deps);
    await loginAccount({ email: "ana@example.com", password: "wrong password" }, deps);

    const logged = logger.output();
    expect(logger.calls).toHaveLength(2);
    expect(logged).not.toContain(PASSWORD);
    expect(logged).not.toContain("wrong password");
    expect(logged).not.toContain(RAW_TOKEN);
    expect(logged).not.toContain(hashSessionToken(RAW_TOKEN));
    expect(logged).not.toContain("ana@example.com");
  });
});
