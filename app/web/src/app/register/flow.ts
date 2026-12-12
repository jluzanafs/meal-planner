// The register form's logic, apart from Next.js (F1.AC1, AC3, AC11). It reads
// the submitted fields, runs the register use case through a dependency passed
// in, and turns the result into either a form error or a redirect with the
// session token. A thrown error is logged and shown as the form-level message.
// The password is read here and passed on; it is never logged or returned.

import type { RegisterInput, RegisterResult } from "@/lib/auth/register";
import { SERVER_ERROR } from "@/lib/messages";
import type { RegisterFormState } from "@/app/register/form-state";

export type RegisterFlowOutcome =
  | { kind: "error"; state: RegisterFormState }
  | { kind: "redirect"; redirectTo: string; sessionToken: string };

export type RegisterFlowDependencies = {
  register: (input: RegisterInput) => Promise<RegisterResult>;
  logger: {
    error(fields: Record<string, unknown>, message: string): void;
  };
};

// Reads a form field as text. A missing or non-text field is an empty string,
// which the register use case then rejects with the field's message.
export function readFormText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function submitRegisterForm(
  formData: FormData,
  deps: RegisterFlowDependencies,
): Promise<RegisterFlowOutcome> {
  const input: RegisterInput = {
    email: readFormText(formData, "email"),
    password: readFormText(formData, "password"),
    householdName: readFormText(formData, "householdName"),
  };

  let result: RegisterResult;
  try {
    result = await deps.register(input);
  } catch (error) {
    // Only the error's name is logged, never its message or the input fields.
    // The form shows the fixed server-error copy, never the raw error.
    deps.logger.error(
      { event: "auth.register.failed", reason: errorName(error) },
      "registration failed",
    );
    return { kind: "error", state: { status: "error", message: SERVER_ERROR } };
  }

  if (!result.ok) {
    return {
      kind: "error",
      state: result.field === undefined
        ? { status: "error", message: result.message }
        : { status: "error", field: result.field, message: result.message },
    };
  }

  return { kind: "redirect", redirectTo: result.redirectTo, sessionToken: result.sessionToken };
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}
