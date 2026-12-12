import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import HomeError from "@/app/(app)/error";
import HomeLoading from "@/app/(app)/loading";
import { HomeContent, isAccountCreated } from "@/app/(app)/(household)/home-content";
import { loadSignedInHousehold } from "@/app/(app)/household-load";
import type { SessionLookupRow, SessionStore } from "@/lib/auth/session";
import type { SessionRow } from "@/lib/auth/ports";
import { hashSessionToken } from "@/lib/auth/token";
import type { HouseholdRow, HouseholdStore } from "@/lib/household/household-store";
import { PRODUCT_NAME } from "@/components/layout/AppShell";
import { ACCOUNT_CREATED } from "@/lib/messages";

// Component and load tests (jsdom and React Testing Library). No real clock,
// network, database or running app: the session and household stores are fakes,
// and the clock is a fixed instant.

// The real Server Action reads cookies and the database; the loading and error
// states only need a stand-in to hand to the Log out button.
vi.mock("@/app/(app)/actions", () => ({
  logoutAction: vi.fn(async () => null),
}));

afterEach(() => {
  cleanup();
});

const FIXED_NOW = new Date("2026-12-13T09:30:00.000Z");
const LIVE_TOKEN = "fake-live-token";
const HOUSEHOLD: HouseholdRow = {
  id: "household-a",
  name: "The Smith household",
  createdAt: "2026-12-01T10:00:00.000Z",
};

describe("home page", () => {
  it("F1.AC1 home shows Account created. after registering", () => {
    render(<HomeContent householdName={HOUSEHOLD.name} showAccountCreated={true} />);

    const status = screen.getByRole("status");
    expect(status.textContent).toBe(ACCOUNT_CREATED);
    expect(ACCOUNT_CREATED).toBe("Account created.");
  });

  it("F1.AC1 a plain home visit shows no Account created. message", () => {
    render(<HomeContent householdName={HOUSEHOLD.name} showAccountCreated={false} />);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(ACCOUNT_CREATED)).toBeNull();
  });

  it("F1.AC1 only status=account-created sets the registration message", () => {
    expect(isAccountCreated({ status: "account-created" })).toBe(true);
    expect(isAccountCreated({ status: ["account-created"] })).toBe(true);
    expect(isAccountCreated({ status: "logged-out" })).toBe(false);
    expect(isAccountCreated({})).toBe(false);
  });

  it("F1.R7 home shows the household name and the empty panel", () => {
    render(<HomeContent householdName={HOUSEHOLD.name} showAccountCreated={false} />);

    expect(screen.getByText(HOUSEHOLD.name)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "No meals planned yet" })).toBeTruthy();
    expect(screen.getByText("Your weekly plan will appear here.")).toBeTruthy();
    // No link until F2 exists.
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("F1.AC9 home shows a skeleton while loading", () => {
    const { container } = render(<HomeLoading />);

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    // The skeleton stands in for the content, so no household panel text shows.
    expect(screen.queryByText("No meals planned yet")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeTruthy();
    expect(screen.getByText(PRODUCT_NAME)).toBeTruthy();
  });

  it("F1.AC7 home loading state keeps the Log out control in the header", () => {
    render(<HomeLoading />);

    expect(screen.getByRole("button", { name: "Log out" })).toBeTruthy();
  });

  it("F1.AC7 home error state keeps the Log out control in the header", () => {
    render(<HomeError error={new Error("boom")} reset={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Log out" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("F1.AC10 home error shows the message and Retry, no raw error", () => {
    const reset = vi.fn();
    const raw = new Error("SQLITE_CANTOPEN: /secret/app.sqlite");
    render(<HomeError error={raw} reset={reset} />);

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Could not load your household. Try again.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(reset).toHaveBeenCalledTimes(1);

    expect(screen.queryByText(/SQLITE_CANTOPEN/)).toBeNull();
    expect(screen.queryByText(/secret/)).toBeNull();
    expect(document.body.textContent).not.toContain("Error:");
  });
});

// In-memory session store with one live session for LIVE_TOKEN.
function liveSessionStore(): SessionStore & { deletedIds: string[] } {
  const row: SessionRow & { householdId: string } = {
    id: "session-1",
    accountId: "account-a",
    tokenHash: hashSessionToken(LIVE_TOKEN),
    createdAt: "2026-12-13T09:00:00.000Z",
    expiresAt: "2027-01-12T09:00:00.000Z",
    householdId: HOUSEHOLD.id,
  };
  const deletedIds: string[] = [];
  return {
    deletedIds,
    findSessionByTokenHash(tokenHash: string): SessionLookupRow | null {
      if (tokenHash !== row.tokenHash) {
        return null;
      }
      return { id: row.id, householdId: row.householdId, expiresAt: row.expiresAt };
    },
    deleteSession(id: string): void {
      deletedIds.push(id);
    },
    deleteSessionByTokenHash(): void {
      // Not used by the load.
    },
  };
}

// In-memory household store that records each id it is asked for.
function householdStoreWith(rows: HouseholdRow[]): HouseholdStore & { requestedIds: string[] } {
  const requestedIds: string[] = [];
  return {
    requestedIds,
    findHouseholdById(householdId: string): HouseholdRow | null {
      requestedIds.push(householdId);
      return rows.find((row) => row.id === householdId) ?? null;
    },
  };
}

describe("home load", () => {
  it("F1.AC8 logged-out visit to home redirects to login with / remembered", () => {
    const sessions = liveSessionStore();
    const households = householdStoreWith([HOUSEHOLD]);

    const outcome = loadSignedInHousehold(
      { sessionToken: undefined, requestedPath: "/" },
      { sessionStore: sessions, householdStore: households, clock: () => FIXED_NOW },
    );

    expect(outcome).toEqual({
      kind: "redirect",
      redirectTo: "/login?next=%2F&reason=protected",
    });
    expect(households.requestedIds).toEqual([]);
  });

  it("F1.AC12 household lookup uses the signed-in household id only", () => {
    const sessions = liveSessionStore();
    const households = householdStoreWith([
      HOUSEHOLD,
      { id: "household-b", name: "Other home", createdAt: "2026-12-02T10:00:00.000Z" },
    ]);

    const outcome = loadSignedInHousehold(
      { sessionToken: LIVE_TOKEN, requestedPath: "/" },
      { sessionStore: sessions, householdStore: households, clock: () => FIXED_NOW },
    );

    expect(households.requestedIds).toEqual([HOUSEHOLD.id]);
    expect(outcome).toEqual({ kind: "ok", household: HOUSEHOLD });
  });

  it("F1.AC10 a signed-in session with no household row is an error, not an empty page", () => {
    const sessions = liveSessionStore();
    const households = householdStoreWith([]);

    expect(() =>
      loadSignedInHousehold(
        { sessionToken: LIVE_TOKEN, requestedPath: "/" },
        { sessionStore: sessions, householdStore: households, clock: () => FIXED_NOW },
      ),
    ).toThrow("signed-in session has no household row");
  });
});
