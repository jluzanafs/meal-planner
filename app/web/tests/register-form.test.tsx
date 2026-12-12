import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RegisterForm, type RegisterAction } from "@/components/auth/RegisterForm";
import { INITIAL_REGISTER_STATE, type RegisterFormState } from "@/app/register/form-state";
import { submitRegisterForm, type RegisterFlowDependencies } from "@/app/register/flow";
import type { RegisterInput, RegisterResult } from "@/lib/auth/register";
import {
  EMAIL_REQUIRED,
  EMAIL_TAKEN,
  PASSWORD_TOO_SHORT,
  SERVER_ERROR,
} from "@/lib/messages";

// Component tests (jsdom and React Testing Library). The Server Action is a
// fake that records what it was called with. No real clock, network, database
// or running app is used. Passwords in these tests are fake values.

afterEach(() => {
  cleanup();
});

const PASSWORD = "fake-password-123";

type ActionCall = {
  email: string;
  password: string;
  householdName: string;
  previous: RegisterFormState;
};

// A fake Server Action. Each call is recorded; the response comes from respond.
function fakeAction(respond: (call: ActionCall) => Promise<RegisterFormState>): {
  action: RegisterAction;
  calls: ActionCall[];
} {
  const calls: ActionCall[] = [];
  const action: RegisterAction = async (previous, formData) => {
    const call: ActionCall = {
      email: String(formData.get("email")),
      password: String(formData.get("password")),
      householdName: String(formData.get("householdName")),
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

function renderForm(action: RegisterAction): void {
  render(<RegisterForm action={action} />);
}

function emailInput(): HTMLInputElement {
  return screen.getByLabelText(/^Email/) as HTMLInputElement;
}

function passwordInput(): HTMLInputElement {
  return screen.getByLabelText(/^Password/) as HTMLInputElement;
}

function householdInput(): HTMLInputElement {
  return screen.getByLabelText(/^Household name/) as HTMLInputElement;
}

function submitButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: /^Create account|^Creating account/ }) as HTMLButtonElement;
}

function formElement(): HTMLFormElement {
  const form = submitButton().closest("form");
  if (form === null) {
    throw new Error("register form not found");
  }
  return form;
}

function typeValues(values: { email: string; password: string; householdName: string }): void {
  fireEvent.change(emailInput(), { target: { value: values.email } });
  fireEvent.change(passwordInput(), { target: { value: values.password } });
  fireEvent.change(householdInput(), { target: { value: values.householdName } });
}

const VALID = { email: "ana@example.com", password: PASSWORD, householdName: "Silva house" };

describe("RegisterForm", () => {
  it("F1.AC1 sends the typed email, password and household name to the action", async () => {
    const { action, calls } = fakeAction(async () => ({ status: "idle" }));
    renderForm(action);

    typeValues(VALID);
    fireEvent.click(submitButton());

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].email).toBe("ana@example.com");
    expect(calls[0].password).toBe(PASSWORD);
    expect(calls[0].householdName).toBe("Silva house");
    expect(calls[0].previous).toEqual(INITIAL_REGISTER_STATE);
  });

  it("F1.AC2 shows the field message next to the field and moves focus to it", async () => {
    const { action } = fakeAction(async () => ({
      status: "error",
      field: "email",
      message: EMAIL_REQUIRED,
    }));
    renderForm(action);
    typeValues({ email: "   ", password: PASSWORD, householdName: "Silva house" });

    fireEvent.click(submitButton());

    const message = await screen.findByText(EMAIL_REQUIRED);
    expect(emailInput().getAttribute("aria-invalid")).toBe("true");
    expect(emailInput().getAttribute("aria-describedby")).toBe(message.parentElement?.id);
    expect(message.parentElement?.id).toBe("register-email-error");
    await waitFor(() => expect(document.activeElement).toBe(emailInput()));
    // The other typed values stay in the form.
    expect(householdInput().value).toBe("Silva house");
    expect(passwordInput().value).toBe("");
  });

  it("F1.AC2 a password message goes under the password field and focuses it", async () => {
    const { action } = fakeAction(async () => ({
      status: "error",
      field: "password",
      message: PASSWORD_TOO_SHORT,
    }));
    renderForm(action);
    typeValues({ email: "ana@example.com", password: "short", householdName: "Silva house" });

    fireEvent.click(submitButton());

    expect(await screen.findByText(PASSWORD_TOO_SHORT)).toBeTruthy();
    expect(passwordInput().getAttribute("aria-describedby")).toBe("register-password-error");
    await waitFor(() => expect(document.activeElement).toBe(passwordInput()));
    expect(emailInput().value).toBe("ana@example.com");
    expect(householdInput().value).toBe("Silva house");
  });

  it("F1.AC3 duplicate email shows its message under the email field", async () => {
    const { action } = fakeAction(async () => ({
      status: "error",
      field: "email",
      message: EMAIL_TAKEN,
    }));
    renderForm(action);
    typeValues(VALID);

    fireEvent.click(submitButton());

    const message = await screen.findByText(EMAIL_TAKEN);
    expect(message.parentElement?.id).toBe("register-email-error");
    expect(emailInput().getAttribute("aria-describedby")).toBe("register-email-error");
    expect(emailInput().getAttribute("aria-invalid")).toBe("true");
    // It is not a form-level message: the announced region stays empty.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(emailInput().value).toBe("ana@example.com");
  });

  it("F1.AC4 second press does nothing and the button shows Creating account…", async () => {
    const pending = deferred<RegisterFormState>();
    const { action, calls } = fakeAction(() => pending.promise);
    renderForm(action);
    typeValues(VALID);

    fireEvent.click(submitButton());
    const busy = await screen.findByRole("button", { name: "Creating account…" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);

    // A second press, by click and by submitting the form directly, is ignored.
    fireEvent.click(busy);
    fireEvent.submit(formElement());

    expect(calls).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Creating account…" })).toBeTruthy();

    await act(async () => {
      pending.resolve({ status: "error", message: SERVER_ERROR });
    });
    expect(await screen.findByRole("button", { name: "Create account" })).toBeTruthy();
  });

  it("F1.AC11 server failure shows Something went wrong. Try again. and keeps the typed values", async () => {
    const { action } = fakeAction(async () => ({ status: "error", message: SERVER_ERROR }));
    renderForm(action);
    typeValues(VALID);

    fireEvent.click(submitButton());

    const alertText = await screen.findByText(SERVER_ERROR);
    expect(alertText.closest('[aria-live="polite"]')).not.toBeNull();
    expect(emailInput().value).toBe("ana@example.com");
    expect(householdInput().value).toBe("Silva house");
    // The password is never kept after an error.
    expect(passwordInput().value).toBe("");
  });

  it("F1.AC11 a request that never reaches the server shows Something went wrong. Try again.", async () => {
    const { action } = fakeAction(async () => {
      throw new TypeError("Failed to fetch");
    });
    renderForm(action);
    typeValues(VALID);

    fireEvent.click(submitButton());

    expect(await screen.findByText(SERVER_ERROR)).toBeTruthy();
    expect(emailInput().value).toBe("ana@example.com");
    expect(householdInput().value).toBe("Silva house");
    expect(submitButton().disabled).toBe(false);
  });

  it("F1.AC2 every field has a visible label and the required marker", () => {
    const { action } = fakeAction(async () => ({ status: "idle" }));
    renderForm(action);

    expect(emailInput().type).toBe("email");
    expect(passwordInput().type).toBe("password");
    expect(householdInput().type).toBe("text");
    // Each of the three fields carries the screen-reader "(required)" marker.
    expect(screen.getAllByText("(required)")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Show password" })).toBeTruthy();
  });
});

function fakeLogger(): {
  logger: RegisterFlowDependencies["logger"];
  lines: Array<{ fields: Record<string, unknown>; message: string }>;
} {
  const lines: Array<{ fields: Record<string, unknown>; message: string }> = [];
  return {
    logger: {
      error: (fields, message) => {
        lines.push({ fields, message });
      },
    },
    lines,
  };
}

function formDataOf(values: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

describe("submitRegisterForm", () => {
  it("F1.AC1 redirect target is / with the account-created message and the session token", async () => {
    const registerCalls: RegisterInput[] = [];
    const result: RegisterResult = {
      ok: true,
      redirectTo: "/?status=account-created",
      sessionToken: "fake-session-token",
    };
    const { logger } = fakeLogger();

    const outcome = await submitRegisterForm(formDataOf({ ...VALID }), {
      register: async (input) => {
        registerCalls.push(input);
        return result;
      },
      logger,
    });

    expect(outcome).toEqual({
      kind: "redirect",
      redirectTo: "/?status=account-created",
      sessionToken: "fake-session-token",
    });
    expect(registerCalls).toEqual([VALID]);
  });

  it("F1.AC3 a duplicate email comes back as the email field error", async () => {
    const { logger } = fakeLogger();

    const outcome = await submitRegisterForm(formDataOf({ ...VALID }), {
      register: async () => ({ ok: false, field: "email", message: EMAIL_TAKEN }),
      logger,
    });

    expect(outcome).toEqual({
      kind: "error",
      state: { status: "error", field: "email", message: EMAIL_TAKEN },
    });
  });

  it("F1.AC2 a form-level error comes back without a field", async () => {
    const { logger } = fakeLogger();

    const outcome = await submitRegisterForm(formDataOf({ ...VALID }), {
      register: async () => ({ ok: false, message: "Something else." }),
      logger,
    });

    expect(outcome).toEqual({ kind: "error", state: { status: "error", message: "Something else." } });
  });

  it("F1.AC11 a thrown error becomes the server-failure message, and is logged without the password", async () => {
    const { logger, lines } = fakeLogger();

    const outcome = await submitRegisterForm(formDataOf({ ...VALID }), {
      register: async () => {
        throw new Error(`database is locked while saving ${PASSWORD}`);
      },
      logger,
    });

    expect(outcome).toEqual({ kind: "error", state: { status: "error", message: SERVER_ERROR } });
    expect(lines).toEqual([
      {
        fields: { event: "auth.register.failed", reason: "Error" },
        message: "registration failed",
      },
    ]);
    expect(JSON.stringify(lines)).not.toContain(PASSWORD);
  });

  it("F1.AC1 a missing field is passed on as an empty string, not a crash", async () => {
    const seen: RegisterInput[] = [];
    const { logger } = fakeLogger();
    const formData = new FormData();
    formData.set("email", "ana@example.com");

    await submitRegisterForm(formData, {
      register: async (input) => {
        seen.push(input);
        return { ok: false, field: "password", message: "Enter a password." };
      },
      logger,
    });

    expect(seen).toEqual([{ email: "ana@example.com", password: "", householdName: "" }]);
  });
});
