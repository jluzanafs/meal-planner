// Ports for the register use case (F1). The use case depends only on these
// interfaces. The SQLite adapter, the real clock, hasher, logger, id and token
// sources are supplied by the entry point (a route handler, in a later task).

export interface HouseholdRow {
  id: string;
  name: string;
  createdAt: string;
}

export interface AccountRow {
  id: string;
  householdId: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface SessionRow {
  id: string;
  accountId: string;
  // SHA-256 hex of the session token. The raw token is never stored.
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
}

// Raised by the store when the account email is already taken (the unique
// constraint on account.email). The use case turns it into the email field error.
export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "DuplicateEmailError";
  }
}

// The writes the register use case makes inside its transaction.
export interface RegisterWriter {
  insertHousehold(row: HouseholdRow): void;
  // Throws DuplicateEmailError when the email is already registered.
  insertAccount(row: AccountRow): void;
  insertSession(row: SessionRow): void;
}

// Runs work in one transaction. If work throws, every write it made is undone
// and the error is rethrown. Returns what work returns.
export interface RegisterStore {
  inTransaction<T>(work: (writer: RegisterWriter) => T): T;
}

// Hashes a password (salted, slow). Resolves to the stored hash string.
export type PasswordHasher = (password: string) => Promise<string>;

// Returns a new raw session token. Only its hash is stored.
export type TokenSource = () => string;

// Returns a new record id.
export type IdSource = () => string;

// Returns the current instant. Anything time-based is taken from here.
export type Clock = () => Date;

// The part of the project logger the use case uses. Callers never pass a
// password, a token or an email in the fields.
export interface AuthLogger {
  info(fields: Record<string, unknown>, message: string): void;
}
