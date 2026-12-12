import { describe, expect, it } from "vitest";
import {
  DuplicateEmailError,
  type AccountRow,
  type AuthLogger,
  type HouseholdRow,
  type RegisterStore,
  type RegisterWriter,
  type SessionRow,
} from "@/lib/auth/ports";
import { registerAccount, REGISTER_REDIRECT, type RegisterDependencies } from "@/lib/auth/register";
import {
  createSqliteRegisterStore,
  isDuplicateEmailError,
  type SqliteDatabase,
  type SqliteStatement,
} from "@/lib/auth/sqlite-store";
import { hashSessionToken, createSessionToken } from "@/lib/auth/token";
import { EMAIL_TAKEN, EMAIL_INVALID, PASSWORD_TOO_SHORT, HOUSEHOLD_NAME_TOO_LONG } from "@/lib/messages";

// Fixed instant. The tests never read the real clock.
const FIXED_NOW = new Date("2026-12-13T09:30:00.000Z");
const THIRTY_DAYS_LATER = new Date("2027-01-12T09:30:00.000Z");

const PASSWORD = "correct horse battery";
const RAW_TOKEN_BYTES = Buffer.alloc(32, 7);

type Tables = {
  households: HouseholdRow[];
  accounts: AccountRow[];
  sessions: SessionRow[];
};

// Fake store. A transaction works on a copy and keeps it only when the work
// finishes, so a thrown error leaves the tables as they were (the rollback).
class FakeStore implements RegisterStore {
  tables: Tables = { households: [], accounts: [], sessions: [] };
  transactionCount = 0;

  inTransaction<T>(work: (writer: RegisterWriter) => T): T {
    this.transactionCount += 1;
    const staged: Tables = {
      households: [...this.tables.households],
      accounts: [...this.tables.accounts],
      sessions: [...this.tables.sessions],
    };
    const writer: RegisterWriter = {
      insertHousehold: (row) => {
        staged.households.push(row);
      },
      insertAccount: (row) => {
        if (staged.accounts.some((account) => account.email === row.email)) {
          throw new DuplicateEmailError();
        }
        staged.accounts.push(row);
      },
      insertSession: (row) => {
        staged.sessions.push(row);
      },
    };
    const result = work(writer);
    this.tables = staged;
    return result;
  }
}

// Fake logger. Keeps every call so tests can check what was logged.
class FakeLogger implements AuthLogger {
  calls: Array<{ fields: Record<string, unknown>; message: string }> = [];

  info(fields: Record<string, unknown>, message: string): void {
    this.calls.push({ fields, message });
  }

  // Everything logged, as one string, for "no password or token in the log".
  output(): string {
    return JSON.stringify(this.calls);
  }
}

function makeDeps(overrides: Partial<RegisterDependencies> = {}): {
  deps: RegisterDependencies;
  store: FakeStore;
  logger: FakeLogger;
} {
  const store = new FakeStore();
  const logger = new FakeLogger();
  let counter = 0;
  const deps: RegisterDependencies = {
    store,
    clock: () => FIXED_NOW,
    // Fake hasher: a fixed value that is not the password.
    hasher: async () => "fake-scrypt-hash",
    logger,
    newId: () => {
      counter += 1;
      return `id-${counter}`;
    },
    createToken: () => createSessionToken(() => RAW_TOKEN_BYTES),
    ...overrides,
  };
  return { deps, store, logger };
}

const VALID_INPUT = {
  email: "  Ana@Example.com ",
  password: PASSWORD,
  householdName: "  Silva house  ",
};

describe("registerAccount", () => {
  it("F1.AC1 creates one household, one account and one session in one transaction", async () => {
    const { deps, store } = makeDeps();

    const result = await registerAccount(VALID_INPUT, deps);

    expect(result).toEqual({
      ok: true,
      redirectTo: REGISTER_REDIRECT,
      sessionToken: createSessionToken(() => RAW_TOKEN_BYTES),
    });
    expect(REGISTER_REDIRECT).toBe("/?status=account-created");
    expect(store.transactionCount).toBe(1);
    expect(store.tables.households).toHaveLength(1);
    expect(store.tables.accounts).toHaveLength(1);
    expect(store.tables.sessions).toHaveLength(1);

    const [household] = store.tables.households;
    const [account] = store.tables.accounts;
    const [session] = store.tables.sessions;
    expect(account.householdId).toBe(household.id);
    expect(session.accountId).toBe(account.id);
  });

  it("F1.AC1 stores the email in lower case and the household name trimmed", async () => {
    const { deps, store } = makeDeps();

    await registerAccount(VALID_INPUT, deps);

    expect(store.tables.accounts[0].email).toBe("ana@example.com");
    expect(store.tables.households[0].name).toBe("Silva house");
  });

  it("F1.AC1 a failed write leaves no household, account or session behind", async () => {
    const store = new FakeStore();
    const failingStore: RegisterStore = {
      inTransaction: (work) =>
        store.inTransaction((writer) =>
          work({
            ...writer,
            insertSession: () => {
              throw new Error("disk full");
            },
          }),
        ),
    };
    const { deps } = makeDeps({ store: failingStore });

    await expect(registerAccount(VALID_INPUT, deps)).rejects.toThrow("disk full");
    expect(store.tables).toEqual({ households: [], accounts: [], sessions: [] });
  });

  it("F1.AC3 duplicate email returns the email field error and writes nothing", async () => {
    const { deps, store } = makeDeps();
    await registerAccount(VALID_INPUT, deps);
    const before = {
      households: [...store.tables.households],
      accounts: [...store.tables.accounts],
      sessions: [...store.tables.sessions],
    };

    const result = await registerAccount(
      { email: "ANA@example.com", password: PASSWORD, householdName: "Other house" },
      deps,
    );

    expect(result).toEqual({ ok: false, field: "email", message: EMAIL_TAKEN });
    expect(EMAIL_TAKEN).toBe("An account with this email already exists.");
    expect(store.tables).toEqual(before);
  });

  it("F1.AC3 the SQLite adapter maps the account email unique error to a duplicate", async () => {
    const db = new FakeSqliteDatabase({ failOn: "INSERT INTO account", error: uniqueError("account.email") });
    const { deps } = makeDeps({ store: createSqliteRegisterStore(db) });

    const result = await registerAccount(VALID_INPUT, deps);

    expect(result).toEqual({ ok: false, field: "email", message: EMAIL_TAKEN });
    expect(db.rolledBack).toBe(true);
    expect(db.committed).toBe(false);
  });

  it("F1.AC3 the SQLite adapter rethrows other unique errors", () => {
    expect(isDuplicateEmailError(uniqueError("session.token_hash"))).toBe(false);
    expect(isDuplicateEmailError(uniqueError("account.email"))).toBe(true);
    expect(isDuplicateEmailError(new Error("account.email"))).toBe(false);
  });

  it("F1.AC13 session stores a hash of the token and the logger gets no password or token", async () => {
    const { deps, store, logger } = makeDeps();

    const result = await registerAccount(VALID_INPUT, deps);
    if (!result.ok) {
      throw new Error("expected success");
    }

    const [session] = store.tables.sessions;
    expect(session.tokenHash).toBe(hashSessionToken(result.sessionToken));
    expect(session.tokenHash).not.toBe(result.sessionToken);
    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);

    const logged = logger.output();
    expect(logger.calls).toHaveLength(1);
    expect(logged).not.toContain(PASSWORD);
    expect(logged).not.toContain(result.sessionToken);
    expect(logged).not.toContain(session.tokenHash);
    expect(logged).not.toContain("ana@example.com");
  });

  it("F1.AC13 stored password is a hash, not the password", async () => {
    const { deps, store } = makeDeps();

    await registerAccount(VALID_INPUT, deps);

    const [account] = store.tables.accounts;
    expect(account.passwordHash).toBe("fake-scrypt-hash");
    expect(account.passwordHash).not.toContain(PASSWORD);
  });

  it("F1.AC5 session expires 30 days after it is created", async () => {
    const { deps, store } = makeDeps();

    await registerAccount(VALID_INPUT, deps);

    const [session] = store.tables.sessions;
    expect(session.createdAt).toBe(FIXED_NOW.toISOString());
    expect(session.expiresAt).toBe(THIRTY_DAYS_LATER.toISOString());
  });

  it("F1.AC2 returns the first invalid field and writes nothing", async () => {
    const { deps, store } = makeDeps();

    expect(await registerAccount({ ...VALID_INPUT, email: "   " }, deps)).toEqual({
      ok: false,
      field: "email",
      message: "Enter your email.",
    });
    expect(await registerAccount({ ...VALID_INPUT, email: "not-an-email" }, deps)).toEqual({
      ok: false,
      field: "email",
      message: EMAIL_INVALID,
    });
    expect(await registerAccount({ ...VALID_INPUT, password: "1234567" }, deps)).toEqual({
      ok: false,
      field: "password",
      message: PASSWORD_TOO_SHORT,
    });
    expect(await registerAccount({ ...VALID_INPUT, householdName: "x".repeat(61) }, deps)).toEqual({
      ok: false,
      field: "householdName",
      message: HOUSEHOLD_NAME_TOO_LONG,
    });
    expect(store.transactionCount).toBe(0);
    expect(store.tables).toEqual({ households: [], accounts: [], sessions: [] });
  });

  it("F1.AC2 accepts a password of exactly 8 characters", async () => {
    const { deps, store } = makeDeps();

    const result = await registerAccount({ ...VALID_INPUT, password: "12345678" }, deps);

    expect(result.ok).toBe(true);
    expect(store.tables.accounts).toHaveLength(1);
  });

  it("F1.R8 logs the registration event with ids only", async () => {
    const { deps, logger } = makeDeps();

    await registerAccount(VALID_INPUT, deps);

    expect(logger.calls).toEqual([
      {
        fields: { event: "auth.register.succeeded", householdId: "id-1", accountId: "id-2" },
        message: "account registered",
      },
    ]);
  });
});

// A fake better-sqlite3 database. It records the SQL and the parameters, and
// throws the given error on the statement whose SQL starts with failOn.
class FakeSqliteDatabase implements SqliteDatabase {
  statements: Array<{ sql: string; params: unknown[] }> = [];
  committed = false;
  rolledBack = false;

  constructor(private readonly options: { failOn?: string; error?: Error } = {}) {}

  prepare(sql: string): SqliteStatement {
    return {
      run: (...params: unknown[]) => {
        this.statements.push({ sql, params });
        if (this.options.failOn !== undefined && sql.startsWith(this.options.failOn)) {
          throw this.options.error ?? new Error("fake failure");
        }
        return { changes: 1 };
      },
    };
  }

  transaction(fn: () => void): () => void {
    return () => {
      try {
        fn();
        this.committed = true;
      } catch (error) {
        this.rolledBack = true;
        throw error;
      }
    };
  }
}

// An error shaped like better-sqlite3's unique-constraint failure.
function uniqueError(text: string): Error {
  return Object.assign(new Error(`UNIQUE constraint failed: ${text}`), { code: "SQLITE_CONSTRAINT_UNIQUE" });
}

describe("createSqliteRegisterStore", () => {
  it("F1.AC1 the SQLite adapter passes values as parameters, never in the SQL text", async () => {
    const db = new FakeSqliteDatabase();
    const { deps } = makeDeps({ store: createSqliteRegisterStore(db) });

    await registerAccount(VALID_INPUT, deps);

    expect(db.committed).toBe(true);
    expect(db.statements.map((statement) => statement.sql)).toEqual([
      "INSERT INTO household (id, name, created_at) VALUES (?, ?, ?)",
      "INSERT INTO account (id, household_id, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
      "INSERT INTO session (id, account_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    ]);
    for (const statement of db.statements) {
      expect(statement.sql).not.toContain("Silva");
      expect(statement.sql).not.toContain("ana@example.com");
      expect(statement.sql).not.toContain(PASSWORD);
    }
    expect(db.statements[1].params).toEqual(
      expect.arrayContaining(["ana@example.com", "fake-scrypt-hash"]),
    );
  });

  it("F1.AC13 the SQLite adapter stores the token hash, not the raw token", async () => {
    const db = new FakeSqliteDatabase();
    const { deps } = makeDeps({ store: createSqliteRegisterStore(db) });

    const result = await registerAccount(VALID_INPUT, deps);
    if (!result.ok) {
      throw new Error("expected success");
    }

    const sessionInsert = db.statements[2];
    expect(sessionInsert.params).toContain(hashSessionToken(result.sessionToken));
    expect(sessionInsert.params).not.toContain(result.sessionToken);
  });
});
