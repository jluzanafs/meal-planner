import { describe, expect, it } from "vitest";
import {
  isSafeRedirect,
  normalizeEmail,
  normalizeHouseholdName,
  sessionExpiresAt,
  validateEmail,
  validateHouseholdName,
  validateLoginEmail,
  validateLoginPassword,
  validatePassword,
} from "@/lib/auth/rules";
import {
  EMAIL_INVALID,
  EMAIL_REQUIRED,
  HOUSEHOLD_NAME_REQUIRED,
  HOUSEHOLD_NAME_TOO_LONG,
  LOGIN_PASSWORD_REQUIRED,
  PASSWORD_REQUIRED,
  PASSWORD_TOO_SHORT,
} from "@/lib/messages";

// Fixed instants only. The rules never read the real clock.
const CREATED_AT = new Date("2026-12-13T10:00:00.000Z");

describe("email rules", () => {
  it("F1.AC2 normalizeEmail trims and lower-cases the email", () => {
    expect(normalizeEmail("  Person@Example.COM  ")).toBe("person@example.com");
  });

  it("F1.AC2 accepts a well-formed email, with surrounding spaces and mixed case", () => {
    expect(validateEmail("  Person@Example.com ")).toBeNull();
    expect(validateEmail("a.b+c@sub.example.org")).toBeNull();
  });

  it("F1.AC2 blank email gives the required message, including spaces only", () => {
    expect(validateEmail("")).toBe(EMAIL_REQUIRED);
    expect(validateEmail("   ")).toBe(EMAIL_REQUIRED);
  });

  it("F1.AC2 email without one @, a local part, a domain or a dot in the domain is invalid", () => {
    expect(validateEmail("person.example.com")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@@example.com")).toBe(EMAIL_INVALID);
    expect(validateEmail("@example.com")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@example")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@.com")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@example.")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@example..com")).toBe(EMAIL_INVALID);
  });

  it("F1.AC2 email with a space inside it is invalid", () => {
    expect(validateEmail("per son@example.com")).toBe(EMAIL_INVALID);
    expect(validateEmail("person@exa mple.com")).toBe(EMAIL_INVALID);
  });

  it("F1.AC2 login rejects only a blank email; shape is checked at register", () => {
    expect(validateLoginEmail("  ")).toBe(EMAIL_REQUIRED);
    expect(validateLoginEmail("not-an-email")).toBeNull();
  });
});

describe("household name rules", () => {
  it("F1.AC2 normalizeHouseholdName trims the name", () => {
    expect(normalizeHouseholdName("  The Example House  ")).toBe("The Example House");
  });

  it("F1.AC2 blank or spaces-only household name gives the required message", () => {
    expect(validateHouseholdName("")).toBe(HOUSEHOLD_NAME_REQUIRED);
    expect(validateHouseholdName("     ")).toBe(HOUSEHOLD_NAME_REQUIRED);
  });

  it("F1.AC2 household name of 1 and 60 characters is accepted", () => {
    expect(validateHouseholdName("a")).toBeNull();
    expect(validateHouseholdName("a".repeat(60))).toBeNull();
  });

  it("F1.AC2 household name longer than 60 characters after trimming is too long", () => {
    expect(validateHouseholdName("a".repeat(61))).toBe(HOUSEHOLD_NAME_TOO_LONG);
    expect(validateHouseholdName(`  ${"a".repeat(60)}  `)).toBeNull();
    expect(validateHouseholdName(`  ${"a".repeat(61)}  `)).toBe(HOUSEHOLD_NAME_TOO_LONG);
  });
});

describe("password rules", () => {
  it("F1.AC2 blank password gives the required message", () => {
    expect(validatePassword("")).toBe(PASSWORD_REQUIRED);
    expect(validatePassword("        ")).toBe(PASSWORD_REQUIRED);
  });

  it("F1.AC2 password shorter than 8 characters is too short", () => {
    expect(validatePassword("1234567")).toBe(PASSWORD_TOO_SHORT);
  });

  it("F1.AC2 password of exactly 8 characters is accepted and not trimmed", () => {
    expect(validatePassword("12345678")).toBeNull();
    expect(validatePassword("  secret  ")).toBeNull();
  });

  it("F1.AC2 login rejects only a blank password", () => {
    expect(validateLoginPassword("")).toBe(LOGIN_PASSWORD_REQUIRED);
    expect(validateLoginPassword("short")).toBeNull();
  });
});

describe("F1.AC2 rejects a blank, too long, too short or invalid email, password or household name", () => {
  it("F1.AC2 returns the spec message for each invalid register field", () => {
    expect(validateEmail("")).toBe("Enter your email.");
    expect(validateEmail("name.example.com")).toBe("Enter an email like name@example.com.");
    expect(validatePassword("")).toBe("Enter a password.");
    expect(validatePassword("short")).toBe("Use at least 8 characters.");
    expect(validateHouseholdName("   ")).toBe("Enter a household name.");
    expect(validateHouseholdName("x".repeat(61))).toBe("Use 60 characters or fewer.");
  });

  it("F1.AC2 returns no message for valid register fields", () => {
    expect(validateEmail("name@example.com")).toBeNull();
    expect(validatePassword("correct horse")).toBeNull();
    expect(validateHouseholdName("The Example House")).toBeNull();
  });
});

describe("redirect target rules", () => {
  const ALLOWED = ["/"];

  it("F1.AC8 redirect target accepts only relative in-app paths", () => {
    expect(isSafeRedirect("/", ALLOWED)).toBe("/");
  });

  it("F1.AC8 redirect target rejects full URLs, even when they look like the allowed path", () => {
    expect(isSafeRedirect("https://evil.example/", ALLOWED)).toBeNull();
    expect(isSafeRedirect("http://evil.example/", ALLOWED)).toBeNull();
    expect(isSafeRedirect("javascript:alert(1)", ALLOWED)).toBeNull();
  });

  it("F1.AC8 redirect target rejects protocol-relative, backslash and whitespace forms", () => {
    expect(isSafeRedirect("//evil.example/", ALLOWED)).toBeNull();
    expect(isSafeRedirect("/\\evil.example/", ALLOWED)).toBeNull();
    expect(isSafeRedirect("\\\\evil.example/", ALLOWED)).toBeNull();
    expect(isSafeRedirect(" /", ALLOWED)).toBeNull();
    expect(isSafeRedirect("/\t/", ALLOWED)).toBeNull();
    expect(isSafeRedirect("/\n", ALLOWED)).toBeNull();
  });

  it("F1.AC8 redirect target rejects any path that is not in the allowed list", () => {
    expect(isSafeRedirect("/settings", ALLOWED)).toBeNull();
    expect(isSafeRedirect("/?x=1", ALLOWED)).toBeNull();
    expect(isSafeRedirect("", ALLOWED)).toBeNull();
    expect(isSafeRedirect("/", [])).toBeNull();
  });

  it("F1.AC8 redirect target returns the path when it is in a longer allowed list", () => {
    expect(isSafeRedirect("/meals", ["/", "/meals"])).toBe("/meals");
  });
});

describe("session expiry rules", () => {
  it("F1.AC5 session expires 30 days after creation", () => {
    const expiresAt = sessionExpiresAt(CREATED_AT);
    expect(expiresAt.toISOString()).toBe("2027-01-12T10:00:00.000Z");
    expect(expiresAt.getTime() - CREATED_AT.getTime()).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it("F1.AC5 session expiry does not change the creation instant it was given", () => {
    const createdAt = new Date("2026-12-13T10:00:00.000Z");
    sessionExpiresAt(createdAt);
    expect(createdAt.toISOString()).toBe("2026-12-13T10:00:00.000Z");
  });

  it("F1.AC5 session expiry is computed in UTC across a month end", () => {
    const expiresAt = sessionExpiresAt(new Date("2026-01-20T23:59:59.999Z"));
    expect(expiresAt.toISOString()).toBe("2026-02-19T23:59:59.999Z");
  });
});
