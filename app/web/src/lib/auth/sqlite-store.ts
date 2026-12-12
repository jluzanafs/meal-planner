// SQLite adapter for the register store (F1). Every query passes its values as
// parameters; no value is joined into the SQL text. The database object is
// described by a small interface, so tests pass a fake and never open a file.

import {
  DuplicateEmailError,
  type AccountRow,
  type HouseholdRow,
  type RegisterStore,
  type RegisterWriter,
  type SessionRow,
} from "@/lib/auth/ports";
import type { AccountLookupRow, LoginStore } from "@/lib/auth/login";
import type { SessionLookupRow, SessionStore } from "@/lib/auth/session";

export interface SqliteStatement {
  run(...params: unknown[]): unknown;
}

// A statement that also reads one row (better-sqlite3 get).
export interface SqliteQueryStatement extends SqliteStatement {
  get(...params: unknown[]): unknown;
}

// The part of a better-sqlite3 database the adapter uses.
export interface SqliteDatabase {
  prepare(sql: string): SqliteStatement;
  transaction(fn: () => void): () => void;
}

// The database for the login and session queries, which read rows.
export interface SqliteQueryDatabase extends SqliteDatabase {
  prepare(sql: string): SqliteQueryStatement;
}

const INSERT_HOUSEHOLD = "INSERT INTO household (id, name, created_at) VALUES (?, ?, ?)";
const INSERT_ACCOUNT =
  "INSERT INTO account (id, household_id, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)";
const INSERT_SESSION =
  "INSERT INTO session (id, account_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)";

const UNIQUE_CODE = "SQLITE_CONSTRAINT_UNIQUE";
const EMAIL_UNIQUE_TEXT = "account.email";

// True when the error is the unique-constraint failure on account.email. Other
// unique failures (for example a repeated token hash) are not an email duplicate.
export function isDuplicateEmailError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const code = (error as { code?: unknown }).code;
  return code === UNIQUE_CODE && error.message.includes(EMAIL_UNIQUE_TEXT);
}

export function createSqliteRegisterStore(db: SqliteDatabase): RegisterStore {
  const insertHousehold = db.prepare(INSERT_HOUSEHOLD);
  const insertAccount = db.prepare(INSERT_ACCOUNT);
  const insertSession = db.prepare(INSERT_SESSION);

  const writer: RegisterWriter = {
    insertHousehold(row: HouseholdRow): void {
      insertHousehold.run(row.id, row.name, row.createdAt);
    },
    insertAccount(row: AccountRow): void {
      try {
        insertAccount.run(row.id, row.householdId, row.email, row.passwordHash, row.createdAt);
      } catch (error) {
        if (isDuplicateEmailError(error)) {
          throw new DuplicateEmailError();
        }
        throw error;
      }
    },
    insertSession(row: SessionRow): void {
      insertSession.run(row.id, row.accountId, row.tokenHash, row.createdAt, row.expiresAt);
    },
  };

  return {
    inTransaction<T>(work: (w: RegisterWriter) => T): T {
      const outcome: { value?: T } = {};
      // better-sqlite3 rolls back when the function throws and rethrows the error.
      const run = db.transaction(() => {
        outcome.value = work(writer);
      });
      run();
      return outcome.value as T;
    },
  };
}

const SELECT_ACCOUNT_BY_EMAIL =
  "SELECT id, household_id, password_hash FROM account WHERE email = ?";
const SELECT_SESSION_BY_TOKEN_HASH =
  "SELECT s.id, a.household_id, s.expires_at FROM session s JOIN account a ON a.id = s.account_id WHERE s.token_hash = ?";
const DELETE_SESSION_BY_ID = "DELETE FROM session WHERE id = ?";
const DELETE_SESSION_BY_TOKEN_HASH = "DELETE FROM session WHERE token_hash = ?";

type AccountLookupDbRow = { id: string; household_id: string; password_hash: string };
type SessionLookupDbRow = { id: string; household_id: string; expires_at: string };

// Login and session queries. Every value is a parameter. The household id is
// read through the session's account, so it always comes from the stored row.
export function createSqliteAuthStore(db: SqliteQueryDatabase): LoginStore & SessionStore {
  const selectAccount = db.prepare(SELECT_ACCOUNT_BY_EMAIL);
  const insertSession = db.prepare(INSERT_SESSION);
  const selectSession = db.prepare(SELECT_SESSION_BY_TOKEN_HASH);
  const deleteSessionById = db.prepare(DELETE_SESSION_BY_ID);
  const deleteSessionByHash = db.prepare(DELETE_SESSION_BY_TOKEN_HASH);

  return {
    findAccountByEmail(email: string): AccountLookupRow | null {
      const row = selectAccount.get(email) as AccountLookupDbRow | undefined;
      if (row === undefined) {
        return null;
      }
      return { id: row.id, householdId: row.household_id, passwordHash: row.password_hash };
    },
    insertSession(row: SessionRow): void {
      insertSession.run(row.id, row.accountId, row.tokenHash, row.createdAt, row.expiresAt);
    },
    findSessionByTokenHash(tokenHash: string): SessionLookupRow | null {
      const row = selectSession.get(tokenHash) as SessionLookupDbRow | undefined;
      if (row === undefined) {
        return null;
      }
      return { id: row.id, householdId: row.household_id, expiresAt: row.expires_at };
    },
    deleteSession(id: string): void {
      deleteSessionById.run(id);
    },
    deleteSessionByTokenHash(tokenHash: string): void {
      deleteSessionByHash.run(tokenHash);
    },
  };
}
