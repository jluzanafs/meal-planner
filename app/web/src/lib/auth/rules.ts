// Plain rules for accounts, households and sessions (F1). No I/O and no clock
// reads: anything time-based takes the instant as a parameter, so tests pass
// fixed dates.

import {
  EMAIL_INVALID,
  EMAIL_REQUIRED,
  HOUSEHOLD_NAME_REQUIRED,
  HOUSEHOLD_NAME_TOO_LONG,
  LOGIN_PASSWORD_REQUIRED,
  PASSWORD_REQUIRED,
  PASSWORD_TOO_SHORT,
} from "@/lib/messages";

export const PASSWORD_MIN_LENGTH = 8;
export const HOUSEHOLD_NAME_MAX_LENGTH = 60;
export const SESSION_LIFETIME_DAYS = 30;

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

// One "@", a non-empty local part, and a domain with at least one dot whose
// labels are all non-empty. No spaces anywhere.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

// Characters that must never appear in a redirect target, even if a future
// allowed-list entry were to contain them.
const UNSAFE_REDIRECT_CHARACTERS = /[\\\s\u0000-\u001f\u007f]/;

// Trim and lower-case an email before any check or save.
export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

// Trim a household name before any check or save.
export function normalizeHouseholdName(input: string): string {
  return input.trim();
}

// Register form: returns the field message, or null when the email is valid.
export function validateEmail(input: string): string | null {
  const email = normalizeEmail(input);
  if (email === "") {
    return EMAIL_REQUIRED;
  }
  if (!EMAIL_SHAPE.test(email)) {
    return EMAIL_INVALID;
  }
  return null;
}

// Log-in form: only the blank check applies to the email.
export function validateLoginEmail(input: string): string | null {
  return normalizeEmail(input) === "" ? EMAIL_REQUIRED : null;
}

// Register form: returns the field message, or null when the household name is valid.
export function validateHouseholdName(input: string): string | null {
  const name = normalizeHouseholdName(input);
  if (name === "") {
    return HOUSEHOLD_NAME_REQUIRED;
  }
  if (Array.from(name).length > HOUSEHOLD_NAME_MAX_LENGTH) {
    return HOUSEHOLD_NAME_TOO_LONG;
  }
  return null;
}

// Register form: a password that is blank (empty or spaces only) or shorter
// than 8 characters. The password itself is not trimmed or changed.
export function validatePassword(password: string): string | null {
  if (password.trim() === "") {
    return PASSWORD_REQUIRED;
  }
  if (Array.from(password).length < PASSWORD_MIN_LENGTH) {
    return PASSWORD_TOO_SHORT;
  }
  return null;
}

// Log-in form: only the blank check applies to the password.
export function validateLoginPassword(password: string): string | null {
  return password.trim() === "" ? LOGIN_PASSWORD_REQUIRED : null;
}

// Returns the target when it is a relative in-app path that is in the allowed
// list, otherwise null. Rejects full URLs, protocol-relative "//" paths,
// backslashes, whitespace and control characters.
export function isSafeRedirect(
  target: string,
  allowedPaths: readonly string[],
): string | null {
  if (!target.startsWith("/") || target.startsWith("//")) {
    return null;
  }
  if (UNSAFE_REDIRECT_CHARACTERS.test(target)) {
    return null;
  }
  return allowedPaths.includes(target) ? target : null;
}

// A session lasts exactly 30 days from its creation instant (UTC arithmetic).
// Returns a new Date; the input is not changed.
export function sessionExpiresAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + SESSION_LIFETIME_DAYS * MILLISECONDS_PER_DAY);
}
