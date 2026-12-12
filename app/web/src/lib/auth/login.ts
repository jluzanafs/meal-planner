// Login use case (F1.R2, F1.AC5, F1.AC6, F1.AC13). It checks the input with the
// plain rules, looks the account up by normalised email, and checks the password.
// An unknown email still runs a password check, against a fixed dummy hash, so
// the timing does not show whether the email exists. A correct pair creates a
// session that expires 30 days later; a wrong pair creates none. Every
// dependency is an argument so tests can pass fakes.

import {
  normalizeEmail,
  sessionExpiresAt,
  validateLoginEmail,
  validateLoginPassword,
} from "@/lib/auth/rules";
import type { AuthLogger, Clock, IdSource, SessionRow, TokenSource } from "@/lib/auth/ports";
import { PRODUCTION_SCRYPT_COST } from "@/lib/auth/password";
import { hashSessionToken } from "@/lib/auth/token";
import { LOGIN_FAILED } from "@/lib/messages";

export type AccountLookupRow = {
  id: string;
  householdId: string;
  passwordHash: string;
};

// The queries the login use case makes.
export interface LoginStore {
  // Returns null when no account has this (already normalised) email.
  findAccountByEmail(email: string): AccountLookupRow | null;
  insertSession(row: SessionRow): void;
}

// Resolves true when the password matches the stored hash string.
export type PasswordVerifier = (password: string, stored: string) => Promise<boolean>;

// A well-formed hash at production cost that no password matches. Checking
// against it costs the same as checking a real account.
const DUMMY_SALT = Buffer.alloc(16, 1).toString("base64");
const DUMMY_HASH = Buffer.alloc(PRODUCTION_SCRYPT_COST.keylen, 2).toString("base64");
export const DUMMY_PASSWORD_HASH = [
  "scrypt",
  PRODUCTION_SCRYPT_COST.N,
  PRODUCTION_SCRYPT_COST.r,
  PRODUCTION_SCRYPT_COST.p,
  DUMMY_SALT,
  DUMMY_HASH,
].join("$");

export type LoginInput = {
  email: string;
  password: string;
};

export type LoginFailure = {
  ok: false;
  // Set when the problem belongs to one blank field; absent for the form-level error.
  field?: "email" | "password";
  message: string;
};

export type LoginSuccess = {
  ok: true;
  householdId: string;
  // The raw token for the httpOnly cookie. Only the entry point sets it; never logged.
  sessionToken: string;
};

export type LoginResult = LoginSuccess | LoginFailure;

export type LoginDependencies = {
  store: LoginStore;
  verifyPassword: PasswordVerifier;
  clock: Clock;
  logger: AuthLogger;
  newId: IdSource;
  createToken: TokenSource;
};

export async function loginAccount(
  input: LoginInput,
  deps: LoginDependencies,
): Promise<LoginResult> {
  const emailError = validateLoginEmail(input.email);
  if (emailError !== null) {
    return { ok: false, field: "email", message: emailError };
  }
  const passwordError = validateLoginPassword(input.password);
  if (passwordError !== null) {
    return { ok: false, field: "password", message: passwordError };
  }

  const account = deps.store.findAccountByEmail(normalizeEmail(input.email));
  const matches = await deps.verifyPassword(
    input.password,
    account?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (account === null || !matches) {
    deps.logger.info({ event: "auth.login.rejected" }, "login rejected");
    return { ok: false, message: LOGIN_FAILED };
  }

  const now = deps.clock();
  const sessionToken = deps.createToken();
  deps.store.insertSession({
    id: deps.newId(),
    accountId: account.id,
    tokenHash: hashSessionToken(sessionToken),
    createdAt: now.toISOString(),
    expiresAt: sessionExpiresAt(now).toISOString(),
  });

  deps.logger.info(
    { event: "auth.login.succeeded", householdId: account.householdId, accountId: account.id },
    "login succeeded",
  );
  return { ok: true, householdId: account.householdId, sessionToken };
}
