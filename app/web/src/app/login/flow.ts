// The login form's logic, apart from Next.js (F1.AC6, AC8, AC11). It reads the
// submitted fields, runs the login use case through a dependency passed in, and
// turns the result into either a form error or a redirect with the session
// token. The redirect goes to the remembered page only when the household's
// page list allows it (postLoginDestination), otherwise to "/". A thrown error
// is logged by name and shown as the form-level message. The password is read
// here and passed on; it is never logged or returned.

import type { LoginInput, LoginResult } from "@/lib/auth/login";
import { postLoginDestination } from "@/lib/auth/guard";
import { HOUSEHOLD_PAGES } from "@/lib/household/household-store";
import { SERVER_ERROR } from "@/lib/messages";
import { readFormText } from "@/app/register/flow";
import type { LoginFormState } from "@/app/login/form-state";

export type LoginFlowOutcome =
  | { kind: "error"; state: LoginFormState }
  | { kind: "redirect"; redirectTo: string; sessionToken: string };

export type LoginFlowDependencies = {
  login: (input: LoginInput) => Promise<LoginResult>;
  logger: {
    error(fields: Record<string, unknown>, message: string): void;
  };
};

export async function submitLoginForm(
  formData: FormData,
  deps: LoginFlowDependencies,
): Promise<LoginFlowOutcome> {
  const input: LoginInput = {
    email: readFormText(formData, "email"),
    password: readFormText(formData, "password"),
  };
  const next = readFormText(formData, "next");

  let result: LoginResult;
  try {
    result = await deps.login(input);
  } catch (error) {
    // Only the error's name is logged, never its message or the input fields.
    // The form shows the fixed server-error copy, never the raw error.
    deps.logger.error(
      { event: "auth.login.failed", reason: errorName(error) },
      "login failed",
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

  return {
    kind: "redirect",
    redirectTo: postLoginDestination(next, HOUSEHOLD_PAGES),
    sessionToken: result.sessionToken,
  };
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}
