import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { AppShell, PRODUCT_NAME } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";

// Component tests (jsdom and React Testing Library). No real clock, network or
// database is used: the Log out control is a plain button passed in as a slot.

afterEach(() => {
  cleanup();
});

describe("app shell", () => {
  it("F1.AC7 household header shows the household name and a Log out button", () => {
    render(
      <AppShell
        variant="household"
        title="Home"
        householdName="The Smith household"
        logoutSlot={<Button type="submit" variant="ghost">Log out</Button>}
      >
        <p>Content</p>
      </AppShell>,
    );

    const header = screen.getByRole("banner");
    expect(within(header).getByText("The Smith household")).toBeTruthy();
    expect(within(header).getByText(PRODUCT_NAME)).toBeTruthy();
    expect(within(header).getByRole("button", { name: "Log out" })).toBeTruthy();
  });

  it("F1.AC7 household header keeps the page title as the only h1", () => {
    render(
      <AppShell
        variant="household"
        title="Home"
        householdName="The Smith household"
        logoutSlot={<Button type="submit">Log out</Button>}
      >
        <p>Content</p>
      </AppShell>,
    );

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe("Home");
    expect(screen.getByText("Content")).toBeTruthy();
  });

  it("F1.AC6 public header shows the product name only, with no household or Log out", () => {
    // Shell for the login and register pages (spec Layout): nobody is signed in.
    render(
      <AppShell variant="public" title="Log in">
        <p>Form</p>
      </AppShell>,
    );

    const header = screen.getByRole("banner");
    expect(within(header).getByText(PRODUCT_NAME)).toBeTruthy();
    expect(within(header).queryByRole("button")).toBeNull();
    expect(within(header).queryByText(/Household/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Log in" })).toBeTruthy();
    expect(screen.getByText("Form")).toBeTruthy();
  });
});
