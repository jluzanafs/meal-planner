import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LogoutButton, type LogoutAction } from "@/components/auth/LogoutButton";
import { endSession } from "@/app/(app)/household-load";
import { clearedSessionCookieOptions } from "@/lib/auth/session-cookie";
import { hashSessionToken } from "@/lib/auth/token";

// Component and logic tests (jsdom and React Testing Library). The Server Action
// is a fake that records each call. No real clock, network, database or running
// app is used.

afterEach(() => {
  cleanup();
});

const FAKE_TOKEN = "fake-session-token";

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function logoutButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Log out" }) as HTMLButtonElement;
}

describe("LogoutButton", () => {
  it("F1.AC7 logout button shows pending state and does not double-submit", async () => {
    const pending = deferred();
    let calls = 0;
    const action: LogoutAction = () => {
      calls += 1;
      return pending.promise;
    };
    render(<LogoutButton action={action} />);

    fireEvent.click(logoutButton());
    await waitFor(() => expect(logoutButton().disabled).toBe(true));

    // The pending state keeps the label and marks the form busy.
    expect(logoutButton().textContent).toBe("Log out");
    expect(logoutButton().closest("form")?.getAttribute("aria-busy")).toBe("true");

    // A second press while pending does nothing.
    fireEvent.click(logoutButton());
    fireEvent.submit(logoutButton().closest("form") as HTMLFormElement);
    expect(calls).toBe(1);

    await act(async () => {
      pending.resolve();
    });
  });

  it("F1.AC7 logout button calls the action once on a single press", async () => {
    const pending = deferred();
    let calls = 0;
    const action: LogoutAction = () => {
      calls += 1;
      return pending.promise;
    };
    render(<LogoutButton action={action} />);

    fireEvent.click(logoutButton());

    await waitFor(() => expect(calls).toBe(1));
    await act(async () => {
      pending.resolve();
    });
  });
});

describe("LogoutButton failure path", () => {
  it("F1.AC14 logout failure shows Something went wrong. Try again. and keeps the person on the page", async () => {
    let calls = 0;
    const action: LogoutAction = async () => {
      calls += 1;
      return { message: "Something went wrong. Try again." };
    };
    render(<LogoutButton action={action} />);

    fireEvent.click(logoutButton());

    // The message is in the aria-live region above the button.
    const message = await screen.findByText("Something went wrong. Try again.");
    const region = message.closest("[aria-live]");
    expect(region?.getAttribute("aria-live")).toBe("polite");
    expect(calls).toBe(1);

    // The person stays on the page: the Log out button is back and enabled.
    await waitFor(() => expect(logoutButton().disabled).toBe(false));
    expect(logoutButton().textContent).toBe("Log out");
  });

  it("F1.AC14 a second press after a failure calls the action again", async () => {
    let calls = 0;
    const action: LogoutAction = async () => {
      calls += 1;
      return calls === 1 ? { message: "Something went wrong. Try again." } : null;
    };
    render(<LogoutButton action={action} />);

    fireEvent.click(logoutButton());
    await screen.findByText("Something went wrong. Try again.");

    fireEvent.click(logoutButton());
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() =>
      expect(screen.queryByText("Something went wrong. Try again.")).toBeNull(),
    );
  });
});

describe("logout", () => {
  type Deleted = string[];

  function fakeStore(): { store: { deleteSessionByTokenHash(hash: string): void }; deleted: Deleted } {
    const deleted: Deleted = [];
    return {
      deleted,
      store: {
        deleteSessionByTokenHash(hash: string): void {
          deleted.push(hash);
        },
      },
    };
  }

  // The logger records nothing here; it only has to satisfy the AuthLogger shape.
  const fakeLogger = { info(): void {} };

  it("F1.AC7 logout ends the session by its token hash, not the raw token", () => {
    const { store, deleted } = fakeStore();

    endSession(FAKE_TOKEN, { store, logger: fakeLogger });

    expect(deleted).toEqual([hashSessionToken(FAKE_TOKEN)]);
    expect(deleted).not.toContain(FAKE_TOKEN);
  });

  it("F1.AC7 logout with no cookie deletes nothing", () => {
    const { store, deleted } = fakeStore();

    endSession(undefined, { store, logger: fakeLogger });
    endSession("", { store, logger: fakeLogger });

    expect(deleted).toEqual([]);
  });

  it("F1.AC7 the cleared session cookie keeps the flags and has max age zero", () => {
    const cleared = clearedSessionCookieOptions();

    expect(cleared.maxAge).toBe(0);
    expect(cleared.httpOnly).toBe(true);
    expect(cleared.secure).toBe(true);
    expect(cleared.sameSite).toBe("lax");
    expect(cleared.path).toBe("/");
  });
});
