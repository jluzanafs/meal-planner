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
