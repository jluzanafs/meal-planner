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

export interface SqliteStatement {
  run(...params: unknown[]): unknown;
}

// The part of a better-sqlite3 database the adapter uses.
export interface SqliteDatabase {
  prepare(sql: string): SqliteStatement;
  transaction(fn: () => void): () => void;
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
