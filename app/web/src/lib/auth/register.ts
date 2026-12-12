// Register use case (F1.R1, R5, R8; AC1, AC3, AC13). It checks the input with
// the plain rules, hashes the password, and in one transaction creates the
// household, the account and the session. It takes every dependency as an
// argument so tests can pass fakes.

import {
  normalizeEmail,
  normalizeHouseholdName,
  sessionExpiresAt,
  validateEmail,
  validateHouseholdName,
  validatePassword,
} from "@/lib/auth/rules";
import {
  DuplicateEmailError,
  type AuthLogger,
  type Clock,
  type IdSource,
  type PasswordHasher,
  type RegisterStore,
  type TokenSource,
} from "@/lib/auth/ports";
import { hashSessionToken } from "@/lib/auth/token";
import { EMAIL_TAKEN } from "@/lib/messages";

// Where a successful registration lands (Flow A; AC1).
export const REGISTER_REDIRECT = "/?status=account-created";

export type RegisterInput = {
  email: string;
  password: string;
  householdName: string;
};

export type RegisterFailure = {
  ok: false;
  // Set when the problem belongs to one field; absent for a form-level error.
  field?: "email" | "password" | "householdName";
  message: string;
};

export type RegisterSuccess = {
  ok: true;
  redirectTo: string;
  // The raw token for the httpOnly cookie. Only the entry point sets it; never logged.
  sessionToken: string;
};

export type RegisterResult = RegisterSuccess | RegisterFailure;

export type RegisterDependencies = {
  store: RegisterStore;
  clock: Clock;
  hasher: PasswordHasher;
  logger: AuthLogger;
  newId: IdSource;
  createToken: TokenSource;
};

// Checks the fields in form order and returns the first problem, or null.
function firstFieldError(input: RegisterInput): RegisterFailure | null {
  const emailError = validateEmail(input.email);
  if (emailError !== null) {
    return { ok: false, field: "email", message: emailError };
  }
  const passwordError = validatePassword(input.password);
  if (passwordError !== null) {
    return { ok: false, field: "password", message: passwordError };
  }
  const householdError = validateHouseholdName(input.householdName);
  if (householdError !== null) {
    return { ok: false, field: "householdName", message: householdError };
  }
  return null;
}

export async function registerAccount(
  input: RegisterInput,
  deps: RegisterDependencies,
): Promise<RegisterResult> {
  const invalid = firstFieldError(input);
  if (invalid !== null) {
    return invalid;
  }

  const email = normalizeEmail(input.email);
  const householdName = normalizeHouseholdName(input.householdName);
  const passwordHash = await deps.hasher(input.password);

  const now = deps.clock();
  const createdAt = now.toISOString();
  const householdId = deps.newId();
  const accountId = deps.newId();
  const sessionId = deps.newId();
  const sessionToken = deps.createToken();

  try {
    deps.store.inTransaction((writer) => {
      writer.insertHousehold({ id: householdId, name: householdName, createdAt });
      writer.insertAccount({
        id: accountId,
        householdId,
        email,
        passwordHash,
        createdAt,
      });
      writer.insertSession({
        id: sessionId,
        accountId,
        tokenHash: hashSessionToken(sessionToken),
        createdAt,
        expiresAt: sessionExpiresAt(now).toISOString(),
      });
    });
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      // The transaction was rolled back, so no household was created (AC3).
      deps.logger.info({ event: "auth.register.rejected", reason: "email_taken" }, "registration rejected");
      return { ok: false, field: "email", message: EMAIL_TAKEN };
    }
    throw error;
  }

  deps.logger.info({ event: "auth.register.succeeded", householdId, accountId }, "account registered");
  return { ok: true, redirectTo: REGISTER_REDIRECT, sessionToken };
}
