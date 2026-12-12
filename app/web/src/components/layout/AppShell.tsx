import Link from "next/link";
import type { ReactNode } from "react";

// Global styles and the design tokens. Imported here so every page that renders
// the shell has them (ui-standards.md: every page renders inside the app shell).
import "@/app/globals.css";

export const PRODUCT_NAME = "Meal Planner with Pantry";

type PublicShellProps = {
  variant: "public";
  title: string;
  children: ReactNode;
};

type HouseholdShellProps = {
  variant: "household";
  title: string;
  // Left out when the household is not known (the loading and error states).
  householdName?: string;
  // The Log out control (a form button) is passed in by the page, so the shell
  // stays a plain layout with no session logic.
  logoutSlot: ReactNode;
  children: ReactNode;
};

export type AppShellProps = PublicShellProps | HouseholdShellProps;

// The app shell: header, one page title (the only h1), and the content area.
// The public variant shows the product name only. The household variant also
// shows the household name and a slot for the Log out control. On a phone the
// header wraps, so the Log out control stays visible and nothing overlaps.
export function AppShell(props: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-content flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link
            href="/"
            className="text-base font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {PRODUCT_NAME}
          </Link>
          {props.variant === "household" ? (
            <div className="flex flex-wrap items-center gap-3">
              {props.householdName !== undefined ? (
                <p className="text-sm text-muted-foreground">
                  <span className="sr-only">Household: </span>
                  <span className="font-medium text-foreground">
                    {props.householdName}
                  </span>
                </p>
              ) : null}
              {props.logoutSlot}
            </div>
          ) : null}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-content flex-1 flex-col gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {props.title}
        </h1>
        <div className="flex flex-col gap-6">{props.children}</div>
      </main>
    </div>
  );
}
