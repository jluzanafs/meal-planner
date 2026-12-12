// The login page's query parameters and the status line they produce (F1.AC7,
// F1.AC8). Plain functions with no server-only imports, so they can be unit
// tested with fixed parameters.

import { LOG_IN_TO_CONTINUE, LOGGED_OUT } from "@/lib/messages";

export type LoginPageParams = { [key: string]: string | string[] | undefined };

// The first value of a query parameter, or undefined when it is absent.
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// The status line above the login form. "You are logged out." after Log out
// (status=logged-out); "Log in to continue." after a redirect from a protected
// page (reason=protected or reason=expired). Any other value shows no line.
export function statusMessageFor(params: LoginPageParams): string | undefined {
  if (firstParam(params.status) === "logged-out") {
    return LOGGED_OUT;
  }
  const reason = firstParam(params.reason);
  if (reason === "protected" || reason === "expired") {
    return LOG_IN_TO_CONTINUE;
  }
  return undefined;
}
