import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LoginForm, type LoginAction } from "@/components/auth/LoginForm";
import { INITIAL_LOGIN_STATE, type LoginFormState } from "@/app/login/form-state";
import { submitLoginForm, type LoginFlowDependencies } from "@/app/login/flow";
import { statusMessageFor } from "@/app/login/status";
import type { LoginInput, LoginResult } from "@/lib/auth/login";
import { LOG_IN_TO_CONTINUE, LOGGED_OUT, LOGIN_FAILED, LOGIN_PASSWORD_REQUIRED, EMAIL_REQUIRED, SERVER_ERROR } from "@/lib/messages";

// Component and flow tests (jsdom and React Testing Library). The Server Action
// and the login use case are fakes that record what they were called with. No
// real clock, network, database or running app is used. Passwords here are fake.

afterEach(() => {
  cleanup();
});

const PASSWORD = "fake-password-123";

type ActionCall = {
  email: string;
  password: string;
  next: string;
  previous: LoginFormState;
};

// A fake Server Action. Each call is recorded; the response comes from respond.
function fakeAction(respond: (call: ActionCall) => Promise<LoginFormState>): {
  action: LoginAction;
  calls: ActionCall[];
} {
  const calls: ActionCall[] = [];
  const action: LoginAction = async (previous, formData) => {
    const call: ActionCall = {
      email: String(formData.get("email")),
      password: String(formData.get("password")),
      next: String(formData.get("next") ?? ""),
      previous,
    };
    calls.push(call);
    return respond(call);
  };
  return { action, calls };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function emailInput(): HTMLInputElement {
  return screen.getByLabelText(/^Email/) as HTMLInputElement;
}

function passwordInput(): HTMLInputElement {
  return screen.getByLabelText(/^Password/) as HTMLInputElement;
}

function submitButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: /^Log in$|^Logging in/ }) as HTMLButtonElement;
}

function formElement(): HTMLFormElement {
  const form = submitButton().closest("form");
  if (form === null) {
    throw new Error("login form not found");
  }
  return form;
}

function typeValues(values: { email: string; password: string }): void {
  fireEvent.change(emailInput(), { target: { value: values.email } });
  fireEvent.change(passwordInput(), { target: { value: values.password } });
}

const VALID = { email: "ana@example.com", password: PASSWORD };

describe("LoginForm", () => {
  it("F1.AC6 submit sends the typed email, password and next page to the action", async () => {
    const { action, calls } = fakeAction(async () => ({ status: "idle" }));
    render(<LoginForm action={action} next="/" />);

    typeValues(VALID);
    fireEvent.click(submitButton());

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].email).toBe("ana@example.com");
    expect(calls[0].password).toBe(PASSWORD);
    expect(calls[0].next).toBe("/");
    expect(calls[0].previous).toEqual(INITIAL_LOGIN_STATE);
  });

  it("F1.AC6 wrong credentials show the form error, keep the email and clear the password", async () => {
    const { action } = fakeAction(async () => ({ status: "error", message: LOGIN_FAILED }));
    render(<LoginForm action={action} />);
    typeValues(VALID);

    fireEvent.click(submitButton());

    const message = await screen.findByText(LOGIN_FAILED);
    // The form-level message sits in the polite live region, above the fields.
    expect(message.closest('[aria-live="polite"]')).not.toBeNull();
    expect(message.compareDocumentPosition(emailInput()) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(emailInput().value).toBe("ana@example.com");
    await waitFor(() => expect(passwordInput().value).toBe(""));
    expect(screen.queryByText(EMAIL_REQUIRED)).toBeNull();
  });

  it("F1.AC6 a blank email shows its message under the email field and focuses it", async () => {
    const { action } = fakeAction(async () => ({
      status: "error",
      field: "email",
      message: EMAIL_REQUIRED,
    }));
    render(<LoginForm action={action} />);
    typeValues({ email: "   ", password: PASSWORD });

    fireEvent.click(submitButton());

    const message = await screen.findByText(EMAIL_REQUIRED);
    expect(message.parentElement?.id).toBe("login-email-error");
    expect(emailInput().getAttribute("aria-describedby")).toBe("login-email-error");
    expect(emailInput().getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(emailInput()));
  });

  it("F1.AC6 a blank password shows its message under the password field and focuses it", async () => {
    const { action } = fakeAction(async () => ({
      status: "error",
      field: "password",
      message: LOGIN_PASSWORD_REQUIRED,
    }));
    render(<LoginForm action={action} />);
    typeValues({ email: "ana@example.com", password: "   " });

    fireEvent.click(submitButton());

    const message = await screen.findByText(LOGIN_PASSWORD_REQUIRED);
    expect(message.parentElement?.id).toBe("login-password-error");
    expect(passwordInput().getAttribute("aria-describedby")).toBe("login-password-error");
    await waitFor(() => expect(document.activeElement).toBe(passwordInput()));
    expect(emailInput().value).toBe("ana@example.com");
  });

  it("F1.AC6 pending login button shows Logging in… and blocks a second press", async () => {
    const pending = deferred<LoginFormState>();
    const { action, calls } = fakeAction(() => pending.promise);
    render(<LoginForm action={action} />);
    typeValues(VALID);

    fireEvent.click(submitButton());
    const busy = await screen.findByRole("button", { name: "Logging in…" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(busy);
    fireEvent.submit(formElement());

    expect(calls).toHaveLength(1);

    await act(async () => {
      pending.resolve({ status: "error", message: LOGIN_FAILED });
    });
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
  });

  it("F1.AC6 password show/hide button reveals the password and reports aria-pressed", async () => {
    const { action } = fakeAction(async () => ({ status: "idle" }));
    render(<LoginForm action={action} />);
    typeValues(VALID);
    expect(passwordInput().type).toBe("password");

    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);

    expect(passwordInput().type).toBe("text");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
  });

  it("F1.AC7 status line shows You are logged out. after logout", () => {
    const { action } = fakeAction(async () => ({ status: "idle" }));
    render(<LoginForm action={action} statusMessage={statusMessageFor({ status: "logged-out" })} />);

    const line = screen.getByRole("status");
    expect(line.textContent).toBe(LOGGED_OUT);
    expect(LOGGED_OUT).toBe("You are logged out.");
  });

  it("F1.AC8 status line shows Log in to continue. for protected or expired visits", () => {
    expect(statusMessageFor({ reason: "protected" })).toBe(LOG_IN_TO_CONTINUE);
    expect(statusMessageFor({ reason: "expired" })).toBe(LOG_IN_TO_CONTINUE);
    expect(statusMessageFor({})).toBeUndefined();
  });

  it("F1.AC11 login server failure shows Something went wrong. Try again.", async () => {
    const { action } = fakeAction(async () => ({ status: "error", message: SERVER_ERROR }));
    render(<LoginForm action={action} />);
    typeValues(VALID);

    fireEvent.click(submitButton());

    const alertText = await screen.findByText(SERVER_ERROR);
    expect(alertText.closest('[aria-live="polite"]')).not.toBeNull();
    expect(emailInput().value).toBe("ana@example.com");
    await waitFor(() => expect(passwordInput().value).toBe(""));
  });

  it("F1.AC11 network failure on log in shows Something went wrong. Try again.", async () => {
    const action: LoginAction = async () => {
      throw new TypeError("fetch failed");
    };
    render(<LoginForm action={action} />);
    typeValues(VALID);

    fireEvent.click(submitButton());

    expect(await screen.findByText(SERVER_ERROR)).toBeTruthy();
    expect(emailInput().value).toBe("ana@example.com");
  });
});

type LogEntry = { fields: Record<string, unknown>; message: string };

function fakeFlow(login: (input: LoginInput) => Promise<LoginResult>): {
  deps: LoginFlowDependencies;
  logged: LogEntry[];
} {
  const logged: LogEntry[] = [];
  return {
    deps: {
      login,
      logger: {
        error(fields, message) {
          logged.push({ fields, message });
        },
      },
    },
    logged,
  };
}

function loginForm(values: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

describe("submitLoginForm", () => {
  it("F1.AC6 wrong credentials give the form error and no redirect or session", async () => {
    const { deps } = fakeFlow(async () => ({ ok: false, message: LOGIN_FAILED }));

    const outcome = await submitLoginForm(
      loginForm({ email: "ana@example.com", password: PASSWORD, next: "/" }),
      deps,
    );

    expect(outcome).toEqual({
      kind: "error",
      state: { status: "error", message: LOGIN_FAILED },
    });
  });

  it("F1.AC8 after login returns to an allowed page, otherwise to /", async () => {
    const success = (): Promise<LoginResult> =>
      Promise.resolve({ ok: true, householdId: "household-1", sessionToken: "fake-token" });

    const allowed = fakeFlow(success);
    expect(
      await submitLoginForm(loginForm({ email: "a@example.com", password: PASSWORD, next: "/" }), allowed.deps),
    ).toEqual({ kind: "redirect", redirectTo: "/", sessionToken: "fake-token" });

    const notAllowed = fakeFlow(success);
    expect(
      await submitLoginForm(loginForm({ email: "a@example.com", password: PASSWORD, next: "/meals" }), notAllowed.deps),
    ).toEqual({ kind: "redirect", redirectTo: "/", sessionToken: "fake-token" });

    const fullUrl = fakeFlow(success);
    expect(
      await submitLoginForm(loginForm({ email: "a@example.com", password: PASSWORD, next: "https://example.com" }), fullUrl.deps),
    ).toEqual({ kind: "redirect", redirectTo: "/", sessionToken: "fake-token" });
  });

  it("F1.AC11 thrown login error is logged by name only and shows the server message", async () => {
    const { deps, logged } = fakeFlow(async () => {
      throw new Error("database path /secret/app.sqlite failed");
    });

    const outcome = await submitLoginForm(
      loginForm({ email: "ana@example.com", password: PASSWORD, next: "/" }),
      deps,
    );

    expect(outcome).toEqual({
      kind: "error",
      state: { status: "error", message: SERVER_ERROR },
    });
    expect(logged).toEqual([
      { fields: { event: "auth.login.failed", reason: "Error" }, message: "login failed" },
    ]);
    expect(JSON.stringify(logged)).not.toContain(PASSWORD);
    expect(JSON.stringify(logged)).not.toContain("secret");
  });
});
